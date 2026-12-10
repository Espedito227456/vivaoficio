alter table public.request_upload_reservations
  add column content_sha256 text
  check (content_sha256 is null or content_sha256 ~ '^[0-9a-f]{64}$');

drop function public.reserve_request_media_upload(uuid, text, text, integer);
drop function public.confirm_request_media_upload(uuid, text, text, integer);

create function public.reserve_request_media_upload(
  p_request_id uuid,
  p_idempotency_key text,
  p_media_type text,
  p_byte_size integer,
  p_content_sha256 text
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
     or p_byte_size > 8388608
     or p_content_sha256 is null
     or p_content_sha256 !~ '^[0-9a-f]{64}$' then
    raise exception 'invalid media type, byte size, or content digest';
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
       or v_existing.byte_size is distinct from p_byte_size
       or v_existing.content_sha256 is distinct from p_content_sha256 then
      raise exception 'idempotency key was already used with different upload parameters';
    end if;

    if v_existing.status = 'completed' then
      return query
      select v_existing.id, v_existing.storage_path, v_existing.expires_at,
             v_existing.status, true;
      return;
    end if;

    if v_existing.status = 'pending' and v_existing.expires_at > now() then
      return query
      select v_existing.id, v_existing.storage_path, v_existing.expires_at,
             v_existing.status, true;
      return;
    end if;

    raise exception 'reservation is expired or cancelled';
  end if;

  select count(*) into v_media_count
  from public.request_media media
  where media.request_id = p_request_id;

  select count(*) into v_pending_count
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
    content_sha256,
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
    p_content_sha256,
    'pending',
    v_expires_at
  );

  return query
  select v_reservation_id, v_storage_path, v_expires_at, 'pending'::text, false;
exception
  when unique_violation then
    raise exception 'idempotency key is already in use';
end;
$$;

create function public.confirm_request_media_upload(
  p_reservation_id uuid,
  p_storage_path text,
  p_media_type text,
  p_byte_size integer,
  p_content_sha256 text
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
     or v_reservation.byte_size is distinct from p_byte_size
     or v_reservation.content_sha256 is distinct from p_content_sha256 then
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
  if not exists (
    select 1
    from public.profiles p
    where p.id = v_reservation.uploader_profile_id
      and p.role = 'customer'
      and p.status = 'active'
  ) then
    raise exception 'active customer account required';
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

  select count(*) into v_media_count
  from public.request_media media
  where media.request_id = v_reservation.request_id;
  select count(*) into v_pending_count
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

revoke all on function public.reserve_request_media_upload(uuid, text, text, integer, text)
  from public, anon, authenticated;
grant execute on function public.reserve_request_media_upload(uuid, text, text, integer, text)
  to authenticated;

revoke all on function public.confirm_request_media_upload(uuid, text, text, integer, text)
  from public, anon, authenticated;
grant execute on function public.confirm_request_media_upload(uuid, text, text, integer, text)
  to service_role;
