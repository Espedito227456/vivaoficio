-- Etapa 1 da reestruturacao: conta dual (cliente + profissional na mesma
-- conta) sobre o backend existente.
--
-- Principios:
--   * Migration exclusivamente aditiva: nenhuma tabela, coluna ou dado e
--     removido. A coluna profiles.role permanece dormente, sem uso em
--     autorizacao, para compatibilidade e rollback simples.
--   * Admin vira capacidade adicional (profiles.is_admin), nao papel
--     exclusivo. Nenhum usuario concede privilegio administrativo a si
--     proprio: nao ha grant de insert/update em is_admin para
--     authenticated e o trigger protect_profile_privileges bloqueia
--     qualquer mudanca de is_admin/role/status/auth_user_id por nao-admin.
--   * "E profissional" passa a ser a existencia de professional_details
--     para a conta ativa. A verificacao nasce 'pending' e so muda por
--     aprovacao legitima (admin autenticado ou service_role): policy,
--     grant de colunas e trigger fecham a auto-verificacao no insert e
--     no update.
--   * O cadastro ignora account_type do metadata (inclusive
--     account_type=admin, que nunca concede privilegio) e nao cria
--     professional_details automaticamente; ativar o perfil profissional
--     e um ato posterior da propria conta. Pronto para OAuth (Google),
--     cujo metadata nao traz account_type.
--   * Regras comerciais intactas nesta etapa: creditos, desbloqueio,
--     matching com preco e propostas seguem funcionando como antes;
--     apenas o predicado de papel exclusivo muda nas RPCs abaixo.
--   * Idempotente: pode ser reaplicada sem efeito colateral (o backfill
--     de is_admin so roda na criacao da coluna, para nunca re-promover
--     uma conta legada ja rebaixada).

-- 1. Capacidade administrativa adicional, com backfill unico a partir do
-- papel legado.
do $$
begin
  if not exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'profiles'
      and column_name = 'is_admin'
  ) then
    alter table public.profiles
      add column is_admin boolean not null default false;
    update public.profiles
       set is_admin = true
     where role = 'admin';
  end if;
end
$$;

comment on column public.profiles.is_admin is
  'Capacidade administrativa adicional a conta dual. Somente admin existente ou service_role concede; nunca o proprio usuario.';
comment on column public.profiles.role is
  'Legado dormente da Etapa 1: preservado para compatibilidade/historico, sem uso em autorizacao.';

-- 2. Predicados novos. current_profile_id() nao muda (so auth.uid() e
-- status ativo).
create or replace function public.is_active_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles p
    where p.auth_user_id = (select auth.uid())
      and p.is_admin
      and p.status = 'active'
  )
$$;

create or replace function public.is_active_professional(p_profile_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles p
    join public.professional_details pd
      on pd.profile_id = p.id
    where p.id = p_profile_id
      and p.status = 'active'
  )
$$;

-- Responde apenas sobre a propria sessao; nao enumera terceiros.
create or replace function public.is_professional()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.is_active_professional(public.current_profile_id())
$$;

revoke all on function public.is_professional() from public, anon;
grant execute on function public.is_professional() to authenticated;

-- 3. Cadastro sem tipo de conta. account_type do metadata e ignorado por
-- completo: nao cria papel, nao cria perfil profissional e jamais
-- concede is_admin.
create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_profile_id uuid;
  v_display_name text;
begin
  v_display_name := coalesce(
    nullif(left(new.raw_user_meta_data ->> 'display_name', 100), ''),
    nullif(left(new.raw_user_meta_data ->> 'full_name', 100), ''),
    nullif(split_part(coalesce(new.email, ''), '@', 1), ''),
    'Usuario'
  );

  insert into public.profiles (auth_user_id, display_name, is_admin)
  values (new.id, v_display_name, false)
  on conflict (auth_user_id) do update
    set display_name = excluded.display_name,
        updated_at = now()
  returning id into v_profile_id;

  insert into public.private_contacts (profile_id, email, phone_e164)
  values (v_profile_id, new.email, new.phone)
  on conflict (profile_id) do update
    set email = excluded.email,
        phone_e164 = excluded.phone_e164,
        updated_at = now();

  return new;
end;
$$;

-- 4. Ninguem concede privilegio a si proprio. Alem da ausencia de grant
-- de coluna, o trigger bloqueia mudanca de is_admin/role/status/
-- auth_user_id por qualquer sessao que nao seja admin ativo. Chamadas
-- sem sessao de usuario (service_role/seed) sao o caminho administrativo
-- legitimo e auditavel fora desta funcao.
create or replace function public.protect_profile_privileges()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (
       new.is_admin is distinct from old.is_admin
       or new.role is distinct from old.role
       or new.status is distinct from old.status
       or new.auth_user_id is distinct from old.auth_user_id
     )
     and not public.is_active_admin()
     and auth.uid() is not null then
    raise exception 'privilege changes require an administrator';
  end if;
  return new;
end;
$$;

-- 5. Verificacao profissional pendente ate aprovacao legitima.
-- Insert: policy exige 'pending', o grant de colunas nem permite informar
-- verification_state, e o trigger recusa qualquer outro valor vindo de
-- sessao de usuario nao-admin. Update: trigger recusa mudanca do estado
-- pelo dono; so admin autenticado ou service_role aprova/rejeita.
create or replace function public.protect_professional_verification()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is not null and not public.is_active_admin() then
    if tg_op = 'INSERT' and new.verification_state <> 'pending' then
      raise exception 'professional verification starts pending';
    end if;
    if tg_op = 'UPDATE'
       and new.verification_state is distinct from old.verification_state then
      raise exception 'professional verification requires an administrator';
    end if;
  end if;
  return new;
end;
$$;

revoke all on function public.protect_professional_verification()
  from public, anon, authenticated;

drop trigger if exists protect_professional_verification
  on public.professional_details;
create trigger protect_professional_verification
  before insert or update on public.professional_details
  for each row execute function public.protect_professional_verification();

-- Ativacao do perfil profissional com o mesmo mecanismo transacional de
-- rate limiting das demais escritas (fail-closed, sem bypass via
-- PostgREST). A unicidade da PK ja torna a ativacao idempotente; o teto
-- protege ciclos de criacao repetidos.
create or replace function public.enforce_professional_activation_rate_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.profile_id is distinct from public.current_profile_id() then
    return new;
  end if;

  if not public.consume_rate_limit(
    new.profile_id, 'activate_professional', 5, interval '1 day'
  ) then
    raise exception 'rate_limit_exceeded' using errcode = '54000';
  end if;

  return new;
end;
$$;

revoke all on function public.enforce_professional_activation_rate_limit()
  from public, anon, authenticated;

drop trigger if exists professional_details_activation_rate_limit
  on public.professional_details;
create trigger professional_details_activation_rate_limit
  before insert on public.professional_details
  for each row execute function public.enforce_professional_activation_rate_limit();

-- 6. Policies sem papel exclusivo.
drop policy if exists professional_details_owner_insert
  on public.professional_details;
create policy professional_details_owner_insert on public.professional_details
for insert to authenticated
with check (
  profile_id = (select public.current_profile_id())
  and verification_state = 'pending'
  and exists (
    select 1 from public.profiles p
    where p.id = profile_id and p.status = 'active'
  )
);

drop policy if exists service_requests_customer_insert
  on public.service_requests;
create policy service_requests_customer_insert on public.service_requests
for insert to authenticated
with check (
  customer_profile_id = (select public.current_profile_id())
  and status = 'draft'
  and published_at is null
  and completed_at is null
  and exists (
    select 1 from public.profiles p
    where p.id = customer_profile_id and p.status = 'active'
  )
);

-- Grants de coluna: authenticated nunca escreve is_admin/role/status em
-- profiles (ja era assim; reafirmado) e nunca informa
-- verification_state ao criar o perfil profissional.
revoke insert, update on public.profiles from authenticated;
grant update (display_name, avatar_url) on public.profiles to authenticated;
-- Admin legitimo concede/revoga is_admin e aprova verificacao pela
-- sessao autenticada; quem nao e admin e barrado pelo trigger
-- protect_profile_privileges / protect_professional_verification e
-- pelo RLS, mesmo com o grant de coluna presente.
grant update (is_admin, status) on public.profiles to authenticated;
revoke insert on public.professional_details from authenticated;
grant insert (profile_id, business_name, bio)
  on public.professional_details to authenticated;
grant update (verification_state) on public.professional_details
  to authenticated;

-- 7. RPCs existentes com o predicado trocado e o corpo preservado.
-- create_service_request: corpo preservado; apenas o predicado de papel exclusivo muda
-- (conta ativa / existencia de professional_details).
create or replace function public.create_service_request(
  p_category_id uuid,
  p_city_id uuid,
  p_description text,
  p_requested_timeframe text,
  p_service_context text,
  p_postal_code text,
  p_latitude double precision,
  p_longitude double precision,
  p_street text,
  p_street_number text,
  p_complement text,
  p_neighborhood text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_profile_id uuid := public.current_profile_id();
  v_request_id uuid;
begin
  if v_profile_id is null or not exists (
    select 1 from public.profiles p
    where p.id = v_profile_id and p.status = 'active'
  ) then
    raise exception 'active customer account required';
  end if;

  if char_length(trim(coalesce(p_description, ''))) not between 10 and 5000
     or p_requested_timeframe not in ('urgent', 'within_7_days', 'within_15_days', 'within_30_days', 'undecided')
     or p_postal_code !~ '^[0-9]{5}-?[0-9]{3}$'
     or not (p_latitude between -90 and 90)
     or not (p_longitude between -180 and 180)
     or char_length(coalesce(p_street, '')) > 200
     or char_length(coalesce(p_street_number, '')) > 40
     or char_length(coalesce(p_complement, '')) > 100
     or char_length(coalesce(p_neighborhood, '')) > 120 then
    raise exception 'service request fields are invalid';
  end if;

  insert into public.service_requests (
    customer_profile_id,
    category_id,
    city_id,
    service_context,
    requested_timeframe,
    description
  )
  values (
    v_profile_id,
    p_category_id,
    p_city_id,
    nullif(trim(coalesce(p_service_context, '')), ''),
    p_requested_timeframe,
    trim(p_description)
  )
  returning id into v_request_id;

  insert into public.request_locations (
    request_id,
    postal_code,
    street,
    street_number,
    complement,
    neighborhood,
    location
  )
  values (
    v_request_id,
    p_postal_code,
    nullif(trim(coalesce(p_street, '')), ''),
    nullif(trim(coalesce(p_street_number, '')), ''),
    nullif(trim(coalesce(p_complement, '')), ''),
    nullif(trim(coalesce(p_neighborhood, '')), ''),
    extensions.st_setsrid(extensions.st_makepoint(p_longitude, p_latitude), 4326)::extensions.geography
  );

  perform public.publish_service_request(v_request_id);
  return v_request_id;
end;
$$;

-- publish_service_request: corpo preservado; apenas o predicado de papel exclusivo muda
-- (conta ativa / existencia de professional_details).
create or replace function public.publish_service_request(p_request_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_profile_id uuid := public.current_profile_id();
  v_request_id uuid;
begin
  if v_profile_id is null or not exists (
    select 1 from public.profiles p
    where p.id = v_profile_id and p.status = 'active'
  ) then
    raise exception 'active customer account required';
  end if;

  select r.id into v_request_id
  from public.service_requests r
  where r.id = p_request_id
    and r.customer_profile_id = v_profile_id
    and r.status = 'open'
    and r.published_at is not null
  for update;

  if found then
    return v_request_id;
  end if;

  select r.id into v_request_id
  from public.service_requests r
  join public.service_categories c on c.id = r.category_id and c.active
  join public.cities city on city.id = r.city_id and city.active
  join public.request_locations location on location.request_id = r.id
  where r.id = p_request_id
    and r.customer_profile_id = v_profile_id
    and r.status = 'draft'
  for update of r;

  if not found then
    raise exception 'draft request is invalid or unavailable';
  end if;

  update public.service_requests
  set status = 'open',
      published_at = now(),
      expires_at = now() + interval '14 days'
  where id = v_request_id;

  insert into public.outbox_events (event_type, aggregate_id, payload, idempotency_key)
  values ('request.published', v_request_id, '{}'::jsonb, 'request-published:' || v_request_id::text)
  on conflict (idempotency_key) do nothing;

  return v_request_id;
end;
$$;

-- reserve_request_media_upload: corpo preservado; apenas o predicado de papel exclusivo muda
-- (conta ativa / existencia de professional_details).
create or replace function public.reserve_request_media_upload(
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

-- confirm_request_media_upload: corpo preservado; apenas o predicado de papel exclusivo muda
-- (conta ativa / existencia de professional_details).
create or replace function public.confirm_request_media_upload(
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

-- unlock_opportunity: corpo preservado; apenas o predicado de papel exclusivo muda
-- (conta ativa / existencia de professional_details).
create or replace function public.unlock_opportunity(p_match_id uuid)
returns table (contact_unlock_id uuid, remaining_credits integer)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_profile_id uuid := public.current_profile_id();
  v_balance integer;
  v_cost integer;
  v_request_id uuid;
  v_unlock_id uuid;
  v_transaction_id uuid;
begin
  if v_profile_id is null or not exists (
    select 1 from public.profiles p
    where p.id = v_profile_id and p.status = 'active'
      and exists (
        select 1 from public.professional_details pd
        where pd.profile_id = p.id
      )
  ) then
    raise exception 'active professional account required';
  end if;

  select w.balance into v_balance
  from public.credit_wallets w
  where w.professional_profile_id = v_profile_id
  for update;

  if not found then
    raise exception 'credit wallet not found';
  end if;

  select u.id into v_unlock_id
  from public.contact_unlocks u
  where u.opportunity_match_id = p_match_id
    and u.professional_profile_id = v_profile_id;

  if found then
    return query select v_unlock_id, v_balance;
    return;
  end if;

  select m.credits_cost, m.request_id
  into v_cost, v_request_id
  from public.opportunity_matches m
  join public.service_requests r on r.id = m.request_id
  where m.id = p_match_id
    and m.professional_profile_id = v_profile_id
    and m.status = 'offered'
    and r.status = 'open'
    and (m.expires_at is null or m.expires_at > now())
    and (r.expires_at is null or r.expires_at > now())
  for update of m;

  if not found then
    raise exception 'opportunity is unavailable';
  end if;

  if v_balance < v_cost then
    raise exception 'insufficient credits';
  end if;

  update public.credit_wallets
  set balance = balance - v_cost,
      updated_at = now()
  where professional_profile_id = v_profile_id
    and balance >= v_cost
  returning balance into v_balance;

  if not found then
    raise exception 'insufficient credits';
  end if;

  v_unlock_id := gen_random_uuid();

  insert into public.credit_transactions (
    professional_profile_id,
    transaction_type,
    credits_delta,
    balance_after,
    reference_type,
    reference_id,
    idempotency_key
  )
  values (
    v_profile_id,
    'unlock',
    -v_cost,
    v_balance,
    'unlock',
    v_unlock_id,
    'unlock:' || v_unlock_id::text
  )
  returning id into v_transaction_id;

  insert into public.contact_unlocks (
    id,
    opportunity_match_id,
    request_id,
    professional_profile_id,
    credits_spent,
    credit_transaction_id
  )
  values (
    v_unlock_id,
    p_match_id,
    v_request_id,
    v_profile_id,
    v_cost,
    v_transaction_id
  );

  update public.opportunity_matches
  set status = 'unlocked'
  where id = p_match_id;

  insert into public.outbox_events (event_type, aggregate_id, payload, idempotency_key)
  values (
    'contact.unlocked',
    v_request_id,
    jsonb_build_object('professional_profile_id', v_profile_id),
    'contact-unlocked:' || v_unlock_id::text
  )
  on conflict (idempotency_key) do nothing;

  insert into public.audit_logs (actor_profile_id, action, entity_type, entity_id, metadata)
  values (
    v_profile_id,
    'opportunity.unlocked',
    'opportunity_match',
    p_match_id,
    jsonb_build_object('professional_profile_id', v_profile_id, 'request_id', v_request_id, 'credits_spent', v_cost)
  );

  return query select v_unlock_id, v_balance;
end;
$$;

-- get_unlocked_customer_contact: corpo preservado; apenas o predicado de papel exclusivo muda
-- (conta ativa / existencia de professional_details).
create or replace function public.get_unlocked_customer_contact(p_request_id uuid)
returns table (display_name text, email text, phone_e164 text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_profile_id uuid := public.current_profile_id();
begin
  if v_profile_id is null or not exists (
    select 1 from public.profiles p
    where p.id = v_profile_id and p.status = 'active'
      and exists (
        select 1 from public.professional_details pd
        where pd.profile_id = p.id
      )
  ) or not exists (
    select 1 from public.contact_unlocks u
    where u.request_id = p_request_id and u.professional_profile_id = v_profile_id
  ) then
    raise exception 'contact access requires an unlock';
  end if;

  return query
  select p.display_name, c.email, c.phone_e164
  from public.service_requests r
  join public.profiles p on p.id = r.customer_profile_id
  join public.private_contacts c on c.profile_id = p.id
  where r.id = p_request_id;
end;
$$;

-- list_my_opportunities: corpo preservado; apenas o predicado de papel exclusivo muda
-- (conta ativa / existencia de professional_details).
create or replace function public.list_my_opportunities(p_limit integer default 25)
returns table (
  match_id uuid,
  request_id uuid,
  category_id uuid,
  category_name text,
  city_name text,
  state_code char(2),
  description text,
  visible_answers jsonb,
  requested_timeframe text,
  distance_meters integer,
  credits_cost integer,
  offered_at timestamptz
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_profile_id uuid := public.current_profile_id();
begin
  if v_profile_id is null or not exists (
    select 1 from public.profiles p
    where p.id = v_profile_id and p.status = 'active'
      and exists (
        select 1 from public.professional_details pd
        where pd.profile_id = p.id
      )
  ) then
    raise exception 'active professional account required';
  end if;

  return query
  select
    m.id,
    r.id,
    r.category_id,
    c.name,
    city.name,
    city.state_code,
    r.description,
    coalesce((
      select jsonb_object_agg(q.question_key, r.answers -> q.question_key)
      from public.category_questions q
      where q.category_id = r.category_id
        and q.active
        and q.visible_to_professionals
        and r.answers ? q.question_key
    ), '{}'::jsonb),
    r.requested_timeframe,
    m.distance_meters,
    m.credits_cost,
    m.offered_at
  from public.opportunity_matches m
  join public.service_requests r on r.id = m.request_id
  join public.service_categories c on c.id = r.category_id
  join public.cities city on city.id = r.city_id
  where m.professional_profile_id = v_profile_id
    and m.status = 'offered'
    and r.status = 'open'
    and (m.expires_at is null or m.expires_at > now())
    and (r.expires_at is null or r.expires_at > now())
  order by m.offered_at desc
  limit greatest(1, least(coalesce(p_limit, 25), 100));
end;
$$;

-- generate_opportunity_matches: corpo preservado; apenas o predicado de papel exclusivo muda
-- (conta ativa / existencia de professional_details).
create or replace function public.generate_opportunity_matches(
  p_request_id uuid,
  p_max_professionals integer default 5
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_request public.service_requests%rowtype;
  v_location extensions.geography;
  v_credits_cost integer;
  v_inserted integer := 0;
begin
  if p_request_id is null
     or p_max_professionals is null
     or p_max_professionals < 1
     or p_max_professionals > 100 then
    raise exception 'invalid matching parameters';
  end if;

  -- Serializa geracoes simultaneas para o mesmo pedido.
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('matching:' || p_request_id::text, 0)
  );

  select r.*
    into v_request
    from public.service_requests r
   where r.id = p_request_id
   for update;

  if not found
     or v_request.status <> 'open'
     or (v_request.expires_at is not null and v_request.expires_at <= now()) then
    return 0;
  end if;

  select rl.location
    into v_location
    from public.request_locations rl
   where rl.request_id = p_request_id;

  if v_location is null then
    return 0;
  end if;

  -- Preco exclusivamente de credit_pricing_rules. Especificidade:
  -- subcategoria+cidade (50) > categoria+cidade (40) > subcategoria (30)
  -- > categoria (20) > cidade (10) > global (0); depois priority maior,
  -- regra mais recente e id, para desempate deterministico.
  select rule.credits_cost
    into v_credits_cost
    from public.credit_pricing_rules rule
   where rule.active
     and (rule.category_id is null
          or rule.category_id = v_request.category_id
          or rule.category_id = v_request.subcategory_id)
     and (rule.city_id is null or rule.city_id = v_request.city_id)
   order by
     case
       when rule.category_id is not null
            and rule.category_id = v_request.subcategory_id
            and rule.city_id is not null then 50
       when rule.category_id is not null
            and rule.category_id = v_request.category_id
            and rule.city_id is not null then 40
       when rule.category_id is not null
            and rule.category_id = v_request.subcategory_id then 30
       when rule.category_id is not null then 20
       when rule.city_id is not null then 10
       else 0
     end desc,
     rule.priority desc,
     rule.updated_at desc,
     rule.id asc
   limit 1;

  -- Sem regra aplicavel nao ha oportunidade cobravel.
  if v_credits_cost is null then
    return 0;
  end if;

  with eligible as (
    select
      pd.profile_id as professional_profile_id,
      pd.verification_state,
      min(extensions.st_distance(area.center, v_location)) as distance_meters
    from public.profiles p
    join public.professional_details pd
      on pd.profile_id = p.id
    join public.professional_service_areas area
      on area.professional_profile_id = pd.profile_id
     and area.active
     and extensions.st_dwithin(area.center, v_location, (area.radius_km * 1000)::double precision)
    where p.status = 'active'
      and pd.verification_state <> 'rejected'
      and exists (
        select 1
          from public.professional_categories pc
         where pc.professional_profile_id = pd.profile_id
           and (pc.category_id = v_request.category_id
                or pc.category_id = v_request.subcategory_id)
      )
    group by pd.profile_id, pd.verification_state
  ),
  ranked as (
    select e.professional_profile_id, e.distance_meters
      from eligible e
     order by
       case when e.verification_state = 'verified' then 0 else 1 end asc,
       e.distance_meters asc,
       e.professional_profile_id asc
     limit p_max_professionals
  ),
  inserted as (
    insert into public.opportunity_matches (
      request_id,
      professional_profile_id,
      status,
      distance_meters,
      credits_cost,
      offered_at,
      expires_at
    )
    select
      p_request_id,
      ranked.professional_profile_id,
      'offered',
      round(ranked.distance_meters)::integer,
      v_credits_cost,
      now(),
      v_request.expires_at
    from ranked
    on conflict (request_id, professional_profile_id) do nothing
    returning id
  )
  select count(*)::integer into v_inserted from inserted;

  return v_inserted;
end;
$$;
