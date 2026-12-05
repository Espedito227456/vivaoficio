create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role public.account_role := 'customer';
  v_profile_id uuid;
  v_display_name text;
  v_business_name text;
begin
  if new.raw_user_meta_data ->> 'account_type' = 'professional' then
    v_role := 'professional';
  end if;

  v_display_name := coalesce(
    nullif(left(new.raw_user_meta_data ->> 'display_name', 100), ''),
    nullif(split_part(coalesce(new.email, ''), '@', 1), ''),
    'Usuario'
  );
  v_business_name := coalesce(
    nullif(left(new.raw_user_meta_data ->> 'business_name', 140), ''),
    v_display_name
  );

  insert into public.profiles (auth_user_id, role, display_name)
  values (new.id, v_role, v_display_name)
  on conflict (auth_user_id) do update
    set display_name = excluded.display_name,
        updated_at = now()
  returning id, role into v_profile_id, v_role;

  insert into public.private_contacts (profile_id, email, phone_e164)
  values (v_profile_id, new.email, new.phone)
  on conflict (profile_id) do update
    set email = excluded.email,
        phone_e164 = excluded.phone_e164,
        updated_at = now();

  if v_role = 'professional' then
    insert into public.professional_details (profile_id, business_name)
    values (v_profile_id, v_business_name)
    on conflict (profile_id) do nothing;
  end if;

  return new;
end;
$$;

insert into public.professional_details (profile_id, business_name)
select p.id, p.display_name
from public.profiles p
where p.role = 'professional'
on conflict (profile_id) do nothing;

create or replace function public.admin_adjust_credits(
  p_professional_profile_id uuid,
  p_credits_delta integer,
  p_reason text,
  p_idempotency_key text
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin_profile_id uuid := public.current_profile_id();
  v_balance integer;
  v_transaction_id uuid;
begin
  if not public.is_active_admin() then
    raise exception 'administrator role required';
  end if;
  if p_credits_delta = 0
     or char_length(coalesce(p_reason, '')) not between 5 and 1000
     or char_length(coalesce(p_idempotency_key, '')) not between 12 and 120 then
    raise exception 'non-zero adjustment, audit reason, and idempotency key are required';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(p_idempotency_key, 0)
  );

  select t.balance_after into v_balance
  from public.credit_transactions t
  where t.idempotency_key = p_idempotency_key;

  if found then
    if not exists (
      select 1 from public.credit_transactions t
      where t.idempotency_key = p_idempotency_key
        and t.professional_profile_id = p_professional_profile_id
        and t.credits_delta = p_credits_delta
    ) then
      raise exception 'idempotency key was already used for a different adjustment';
    end if;
    return v_balance;
  end if;

  select w.balance into v_balance
  from public.credit_wallets w
  where w.professional_profile_id = p_professional_profile_id
  for update;

  if not found then
    raise exception 'credit wallet not found';
  end if;

  if v_balance + p_credits_delta < 0 then
    raise exception 'adjustment would create a negative balance';
  end if;

  update public.credit_wallets
  set balance = balance + p_credits_delta,
      updated_at = now()
  where professional_profile_id = p_professional_profile_id
  returning balance into v_balance;

  v_transaction_id := gen_random_uuid();

  insert into public.credit_transactions (
    professional_profile_id,
    transaction_type,
    credits_delta,
    balance_after,
    reference_type,
    reference_id,
    idempotency_key,
    reason,
    created_by_profile_id
  )
  values (
    p_professional_profile_id,
    'adjustment',
    p_credits_delta,
    v_balance,
    'admin',
    v_transaction_id,
    p_idempotency_key,
    p_reason,
    v_admin_profile_id
  );

  insert into public.audit_logs (actor_profile_id, action, entity_type, entity_id, metadata)
  values (
    v_admin_profile_id,
    'credits.adjusted',
    'credit_wallet',
    p_professional_profile_id,
    jsonb_build_object('delta', p_credits_delta, 'balance_after', v_balance, 'reason', p_reason)
  );

  return v_balance;
end;
$$;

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
    where p.id = v_profile_id and p.role = 'customer' and p.status = 'active'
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

revoke all on function public.create_service_request(uuid, uuid, text, text, text, text, double precision, double precision, text, text, text, text) from public, anon;
grant execute on function public.create_service_request(uuid, uuid, text, text, text, text, double precision, double precision, text, text, text, text) to authenticated;

revoke all on public.credit_pricing_rules from anon, authenticated;
revoke select on public.professional_details from anon, authenticated;
grant select (profile_id, business_name, bio, created_at, updated_at)
  on public.professional_details to anon, authenticated;
revoke insert, update, delete on
  public.cities,
  public.service_categories,
  public.category_questions,
  public.credit_packages
from authenticated;

create policy payment_webhook_events_no_user_access on public.payment_webhook_events
for all to anon, authenticated
using (false)
with check (false);
create policy outbox_events_no_user_access on public.outbox_events
for all to anon, authenticated
using (false)
with check (false);
