create table public.request_upload_reservations (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.service_requests(id) on delete cascade,
  uploader_profile_id uuid not null references public.profiles(id) on delete restrict,
  idempotency_key text not null check (char_length(idempotency_key) between 16 and 128),
  storage_path text not null unique,
  media_type text not null check (media_type in ('image/jpeg', 'image/png', 'image/webp')),
  byte_size integer not null check (byte_size between 1 and 8388608),
  status text not null default 'pending'
    check (status in ('pending', 'completed', 'cancelled', 'expired')),
  expires_at timestamptz not null,
  confirmed_media_id uuid references public.request_media(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (uploader_profile_id, idempotency_key)
);

create index request_upload_reservations_request_status_expiry_idx
  on public.request_upload_reservations(request_id, status, expires_at);
create index request_upload_reservations_expiry_idx
  on public.request_upload_reservations(status, expires_at);

alter table public.request_upload_reservations enable row level security;
revoke all on public.request_upload_reservations from anon, authenticated;

create or replace function public.reserve_request_media_upload(
  p_request_id uuid,
  p_idempotency_key text,
  p_media_type text,
  p_byte_size integer
)
returns table (
  reservation_id uuid,
  storage_path text,
  expires_at timestamptz,
  status text,
  reused boolean
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_profile_id uuid := public.current_profile_id();
  v_request_status public.request_status;
  v_customer_profile_id uuid;
  v_existing public.request_upload_reservations%rowtype;
  v_media_count integer;
  v_pending_count integer;
  v_reservation_id uuid;
  v_storage_path text;
  v_expires_at timestamptz;
  v_extension text;
begin
  if v_profile_id is null or not exists (
    select 1
    from public.profiles p
    where p.id = v_profile_id
      and p.role = 'customer'
      and p.status = 'active'
  ) then
    raise exception 'active customer account required';
  end if;

  if char_length(coalesce(p_idempotency_key, '')) not between 16 and 128 then
    raise exception 'idempotency key must contain between 16 and 128 characters';
  end if;

  if p_media_type not in ('image/jpeg', 'image/png', 'image/webp')
     or p_byte_size is null
     or p_byte_size < 1
     or p_byte_size > 8388608 then
    raise exception 'invalid media type or byte size';
  end if;

  select r.status, r.customer_profile_id
  into v_request_status, v_customer_profile_id
  from public.service_requests r
  where r.id = p_request_id
  for update;

  if not found then
    raise exception 'service request not found';
  end if;

  if v_customer_profile_id <> v_profile_id then
    raise exception 'only the request owner may reserve media';
  end if;

  if v_request_status not in ('draft', 'open') then
    raise exception 'media can only be added to active requests';
  end if;

  select *
  into v_existing
  from public.request_upload_reservations reservation
  where reservation.uploader_profile_id = v_profile_id
    and reservation.idempotency_key = p_idempotency_key;

  if found then
    if v_existing.request_id <> p_request_id
       or v_existing.media_type is distinct from p_media_type
       or v_existing.byte_size is distinct from p_byte_size then
      raise exception 'idempotency key was already used with different upload parameters';
    end if;

    if v_existing.status = 'completed' then
      return query
      select v_existing.id,
             v_existing.storage_path,
             v_existing.expires_at,
             v_existing.status,
             true;
      return;
    end if;

    if v_existing.status = 'pending' and v_existing.expires_at > now() then
      return query
      select v_existing.id,
             v_existing.storage_path,
             v_existing.expires_at,
             v_existing.status,
             true;
      return;
    end if;

    raise exception 'reservation is expired or cancelled';
  end if;

  select count(*)
  into v_media_count
  from public.request_media media
  where media.request_id = p_request_id;

  select count(*)
  into v_pending_count
  from public.request_upload_reservations reservation
  where reservation.request_id = p_request_id
    and reservation.status = 'pending'
    and reservation.expires_at > now();

  if v_media_count + v_pending_count >= 5 then
    raise exception 'a service request can contain at most five images';
  end if;

  v_reservation_id := gen_random_uuid();
  v_expires_at := now() + interval '10 minutes';
  v_extension := case p_media_type
    when 'image/jpeg' then 'jpg'
    when 'image/png' then 'png'
    when 'image/webp' then 'webp'
  end;
  v_storage_path := v_profile_id::text || '/' || p_request_id::text
    || '/' || v_reservation_id::text || '.' || v_extension;

  insert into public.request_upload_reservations (
    id,
    request_id,
    uploader_profile_id,
    idempotency_key,
    storage_path,
    media_type,
    byte_size,
    status,
    expires_at
  )
  values (
    v_reservation_id,
    p_request_id,
    v_profile_id,
    p_idempotency_key,
    v_storage_path,
    p_media_type,
    p_byte_size,
    'pending',
    v_expires_at
  );

  return query
  select v_reservation_id, v_storage_path, v_expires_at, 'pending'::text, false;
end;
$$;

create or replace function public.confirm_request_media_upload(
  p_reservation_id uuid,
  p_storage_path text,
  p_media_type text,
  p_byte_size integer
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_reservation public.request_upload_reservations%rowtype;
  v_request_status public.request_status;
  v_customer_profile_id uuid;
  v_media_count integer;
  v_pending_count integer;
  v_media_id uuid;
begin
  if coalesce(auth.jwt() ->> 'role', '') <> 'service_role' then
    raise exception 'service role required';
  end if;

  select *
  into v_reservation
  from public.request_upload_reservations reservation
  where reservation.id = p_reservation_id
  for update;

  if not found then
    raise exception 'upload reservation not found';
  end if;

  if v_reservation.storage_path is distinct from p_storage_path
     or v_reservation.media_type is distinct from p_media_type
     or v_reservation.byte_size is distinct from p_byte_size then
    raise exception 'upload parameters do not match the reservation';
  end if;

  if v_reservation.status = 'completed' then
    if v_reservation.confirmed_media_id is null then
      raise exception 'completed reservation has no media record';
    end if;
    return v_reservation.confirmed_media_id;
  end if;

  if v_reservation.status <> 'pending' then
    raise exception 'upload reservation is not pending';
  end if;

  if v_reservation.expires_at <= now() then
    update public.request_upload_reservations
    set status = 'expired', updated_at = now()
    where id = v_reservation.id;
    raise exception 'upload reservation has expired';
  end if;

  select r.status, r.customer_profile_id
  into v_request_status, v_customer_profile_id
  from public.service_requests r
  where r.id = v_reservation.request_id
  for update;

  if not found
     or v_request_status not in ('draft', 'open')
     or v_customer_profile_id <> v_reservation.uploader_profile_id then
    raise exception 'upload reservation is no longer valid';
  end if;

  select count(*)
  into v_media_count
  from public.request_media media
  where media.request_id = v_reservation.request_id;

  select count(*)
  into v_pending_count
  from public.request_upload_reservations reservation
  where reservation.request_id = v_reservation.request_id
    and reservation.id <> v_reservation.id
    and reservation.status = 'pending'
    and reservation.expires_at > now();

  if v_media_count + v_pending_count + 1 > 5 then
    raise exception 'a service request can contain at most five images';
  end if;

  insert into public.request_media (
    request_id,
    uploader_profile_id,
    storage_path,
    media_type,
    byte_size
  )
  values (
    v_reservation.request_id,
    v_reservation.uploader_profile_id,
    v_reservation.storage_path,
    v_reservation.media_type,
    v_reservation.byte_size
  )
  returning id into v_media_id;

  update public.request_upload_reservations
  set status = 'completed',
      confirmed_media_id = v_media_id,
      updated_at = now()
  where id = v_reservation.id;

  return v_media_id;
end;
$$;

create or replace function public.cancel_request_media_upload(
  p_reservation_id uuid
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if coalesce(auth.jwt() ->> 'role', '') <> 'service_role' then
    raise exception 'service role required';
  end if;

  update public.request_upload_reservations
  set status = 'cancelled', updated_at = now()
  where id = p_reservation_id
    and status = 'pending';

  return found;
end;
$$;

revoke all on function public.reserve_request_media_upload(uuid, text, text, integer)
  from public, anon, authenticated;
grant execute on function public.reserve_request_media_upload(uuid, text, text, integer)
  to authenticated;

revoke all on function public.confirm_request_media_upload(uuid, text, text, integer)
  from public, anon, authenticated;
grant execute on function public.confirm_request_media_upload(uuid, text, text, integer)
  to service_role;

revoke all on function public.cancel_request_media_upload(uuid)
  from public, anon, authenticated;
grant execute on function public.cancel_request_media_upload(uuid)
  to service_role;
