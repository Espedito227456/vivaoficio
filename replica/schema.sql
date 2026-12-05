-- MarketplaceServicos: Supabase Postgres/PostGIS.
-- Execute como migration em projeto autorizado; nao provisiona servicos nem cobra pagamentos.
set timezone = 'UTC';

create schema if not exists extensions;
create extension if not exists postgis with schema extensions;

create type public.account_role as enum ('customer', 'professional', 'admin');
create type public.account_status as enum ('active', 'suspended', 'deleted');
create type public.request_status as enum ('draft', 'open', 'cancelled', 'expired', 'completed');
create type public.opportunity_status as enum ('offered', 'unlocked', 'expired', 'withdrawn');
create type public.credit_transaction_type as enum ('purchase', 'unlock', 'refund', 'expiration', 'adjustment');
create type public.payment_status as enum ('pending', 'approved', 'rejected', 'refunded', 'chargeback');
create type public.verification_status as enum ('pending', 'verified', 'rejected');
create type public.review_status as enum ('pending', 'published', 'rejected');
create type public.outbox_status as enum ('pending', 'processing', 'done', 'failed');

create or replace function public.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create table public.profiles (
  id uuid primary key default gen_random_uuid(),
  auth_user_id uuid unique references auth.users(id) on delete restrict,
  role public.account_role not null default 'customer',
  status public.account_status not null default 'active',
  display_name text not null check (char_length(display_name) between 1 and 100),
  avatar_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.private_contacts (
  profile_id uuid primary key references public.profiles(id) on delete cascade,
  email text,
  phone_e164 text,
  updated_at timestamptz not null default now(),
  check (email is null or char_length(email) <= 320),
  check (phone_e164 is null or char_length(phone_e164) between 8 and 20)
);

create table public.cities (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 100),
  state_code char(2) not null,
  time_zone text not null default 'America/Sao_Paulo',
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (name, state_code)
);

create table public.service_categories (
  id uuid primary key default gen_random_uuid(),
  parent_id uuid references public.service_categories(id) on delete restrict,
  name text not null check (char_length(name) between 1 and 100),
  slug text not null unique,
  description text,
  active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (parent_id is null or parent_id <> id)
);

create table public.category_questions (
  id uuid primary key default gen_random_uuid(),
  category_id uuid not null references public.service_categories(id) on delete cascade,
  question_key text not null check (char_length(question_key) between 1 and 80),
  label text not null check (char_length(label) between 1 and 240),
  question_type text not null check (question_type in ('text', 'select', 'boolean', 'number')),
  options jsonb not null default '[]'::jsonb,
  required boolean not null default false,
  visible_to_professionals boolean not null default false,
  active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (category_id, question_key)
);

create table public.professional_details (
  profile_id uuid primary key references public.profiles(id) on delete cascade,
  business_name text not null check (char_length(business_name) between 1 and 140),
  bio text not null default '' check (char_length(bio) <= 3000),
  verification_state public.verification_status not null default 'pending',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.professional_categories (
  professional_profile_id uuid not null references public.professional_details(profile_id) on delete cascade,
  category_id uuid not null references public.service_categories(id) on delete restrict,
  created_at timestamptz not null default now(),
  primary key (professional_profile_id, category_id)
);

create table public.professional_service_areas (
  id uuid primary key default gen_random_uuid(),
  professional_profile_id uuid not null references public.professional_details(profile_id) on delete cascade,
  city_id uuid not null references public.cities(id) on delete restrict,
  center extensions.geography(point, 4326) not null,
  radius_km numeric(6, 2) not null check (radius_km > 0 and radius_km <= 500),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (professional_profile_id, city_id)
);

create table public.professional_media (
  id uuid primary key default gen_random_uuid(),
  professional_profile_id uuid not null references public.professional_details(profile_id) on delete cascade,
  storage_path text not null unique,
  media_type text not null check (media_type in ('image/jpeg', 'image/png', 'image/webp')),
  byte_size integer not null check (byte_size between 1 and 8388608),
  public_opt_in boolean not null default false,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create table public.service_requests (
  id uuid primary key default gen_random_uuid(),
  customer_profile_id uuid not null references public.profiles(id) on delete restrict,
  category_id uuid not null references public.service_categories(id) on delete restrict,
  subcategory_id uuid references public.service_categories(id) on delete restrict,
  city_id uuid not null references public.cities(id) on delete restrict,
  status public.request_status not null default 'draft',
  service_context text,
  requested_timeframe text not null check (
    requested_timeframe in ('urgent', 'within_7_days', 'within_15_days', 'within_30_days', 'undecided')
  ),
  description text not null check (char_length(description) between 10 and 5000),
  answers jsonb not null default '{}'::jsonb,
  published_at timestamptz,
  expires_at timestamptz,
  completed_at timestamptz,
  selected_professional_profile_id uuid references public.professional_details(profile_id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (subcategory_id is null or subcategory_id <> category_id),
  check (status <> 'open' or published_at is not null),
  check ((status = 'completed') = (completed_at is not null)),
  check (expires_at is null or published_at is null or expires_at > published_at)
);

create table public.request_locations (
  request_id uuid primary key references public.service_requests(id) on delete cascade,
  postal_code text not null check (postal_code ~ '^[0-9]{5}-?[0-9]{3}$'),
  street text,
  street_number text,
  complement text,
  neighborhood text,
  location extensions.geography(point, 4326) not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.request_media (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.service_requests(id) on delete cascade,
  uploader_profile_id uuid not null references public.profiles(id) on delete restrict,
  storage_path text not null unique,
  media_type text not null check (media_type in ('image/jpeg', 'image/png', 'image/webp')),
  byte_size integer not null check (byte_size between 1 and 8388608),
  created_at timestamptz not null default now()
);

create table public.opportunity_matches (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.service_requests(id) on delete cascade,
  professional_profile_id uuid not null references public.professional_details(profile_id) on delete cascade,
  status public.opportunity_status not null default 'offered',
  distance_meters integer not null check (distance_meters >= 0),
  credits_cost integer not null check (credits_cost > 0),
  offered_at timestamptz not null default now(),
  expires_at timestamptz,
  created_at timestamptz not null default now(),
  unique (request_id, professional_profile_id),
  check (expires_at is null or expires_at > offered_at)
);

create table public.credit_packages (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 100),
  credits integer not null check (credits > 0),
  price_minor integer not null check (price_minor > 0),
  currency char(3) not null default 'BRL' check (currency = 'BRL'),
  active boolean not null default true,
  sort_order integer not null default 0,
  created_by_profile_id uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.credit_pricing_rules (
  id uuid primary key default gen_random_uuid(),
  rule_key text not null unique check (char_length(rule_key) between 1 and 120),
  category_id uuid references public.service_categories(id) on delete restrict,
  city_id uuid references public.cities(id) on delete restrict,
  credits_cost integer not null check (credits_cost > 0),
  priority integer not null default 0,
  active boolean not null default true,
  created_by_profile_id uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.credit_wallets (
  professional_profile_id uuid primary key references public.professional_details(profile_id) on delete restrict,
  balance integer not null default 0 check (balance >= 0),
  updated_at timestamptz not null default now()
);

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  professional_profile_id uuid not null references public.professional_details(profile_id) on delete restrict,
  credit_package_id uuid not null references public.credit_packages(id) on delete restrict,
  provider text not null check (provider in ('mercado_pago')),
  provider_payment_id text unique,
  idempotency_key text not null unique,
  status public.payment_status not null default 'pending',
  credits_snapshot integer not null check (credits_snapshot > 0),
  amount_minor integer not null check (amount_minor > 0),
  currency char(3) not null default 'BRL' check (currency = 'BRL'),
  checkout_url text,
  confirmed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.credit_transactions (
  id uuid primary key default gen_random_uuid(),
  professional_profile_id uuid not null references public.credit_wallets(professional_profile_id) on delete restrict,
  payment_id uuid references public.payments(id) on delete set null,
  transaction_type public.credit_transaction_type not null,
  credits_delta integer not null check (credits_delta <> 0),
  balance_after integer not null check (balance_after >= 0),
  reference_type text not null check (reference_type in ('payment', 'unlock', 'refund', 'expiry', 'admin')),
  reference_id uuid,
  idempotency_key text not null unique,
  reason text,
  created_by_profile_id uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  check (
    (transaction_type in ('purchase', 'refund') and credits_delta > 0)
    or (transaction_type = 'unlock' and credits_delta < 0)
    or transaction_type in ('expiration', 'adjustment')
  )
);

create table public.contact_unlocks (
  id uuid primary key default gen_random_uuid(),
  opportunity_match_id uuid not null unique references public.opportunity_matches(id) on delete restrict,
  request_id uuid not null references public.service_requests(id) on delete restrict,
  professional_profile_id uuid not null references public.professional_details(profile_id) on delete restrict,
  credits_spent integer not null check (credits_spent > 0),
  credit_transaction_id uuid not null unique references public.credit_transactions(id) on delete restrict,
  created_at timestamptz not null default now(),
  unique (request_id, professional_profile_id)
);

create table public.service_completions (
  request_id uuid primary key references public.service_requests(id) on delete restrict,
  customer_profile_id uuid not null references public.profiles(id) on delete restrict,
  professional_profile_id uuid not null references public.professional_details(profile_id) on delete restrict,
  customer_confirmed_at timestamptz,
  professional_confirmed_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (completed_at is null or (customer_confirmed_at is not null and professional_confirmed_at is not null))
);

create table public.proposals (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.service_requests(id) on delete cascade,
  professional_profile_id uuid not null references public.professional_details(profile_id) on delete restrict,
  price_minor integer check (price_minor is null or price_minor >= 0),
  currency char(3) not null default 'BRL' check (currency = 'BRL'),
  message text not null check (char_length(message) between 1 and 3000),
  status text not null default 'sent' check (status in ('sent', 'accepted', 'declined', 'withdrawn')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (request_id, professional_profile_id)
);

create table public.conversations (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.service_requests(id) on delete cascade,
  customer_profile_id uuid not null references public.profiles(id) on delete restrict,
  professional_profile_id uuid not null references public.professional_details(profile_id) on delete restrict,
  created_at timestamptz not null default now(),
  unique (request_id, professional_profile_id),
  check (customer_profile_id <> professional_profile_id)
);

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  sender_profile_id uuid not null references public.profiles(id) on delete restrict,
  body text not null check (char_length(body) between 1 and 5000),
  attachment_path text,
  created_at timestamptz not null default now()
);

create table public.reviews (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.service_requests(id) on delete restrict,
  author_profile_id uuid not null references public.profiles(id) on delete restrict,
  professional_profile_id uuid not null references public.professional_details(profile_id) on delete restrict,
  rating smallint not null check (rating between 1 and 5),
  comment text not null default '' check (char_length(comment) <= 2000),
  status public.review_status not null default 'pending',
  moderated_by_profile_id uuid references public.profiles(id) on delete set null,
  moderated_at timestamptz,
  created_at timestamptz not null default now(),
  unique (request_id, author_profile_id)
);

create table public.professional_verifications (
  id uuid primary key default gen_random_uuid(),
  professional_profile_id uuid not null references public.professional_details(profile_id) on delete cascade,
  document_type text not null check (char_length(document_type) between 1 and 60),
  storage_path text not null unique,
  status public.verification_status not null default 'pending',
  reviewed_by_profile_id uuid references public.profiles(id) on delete set null,
  review_note text,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_profile_id uuid not null references public.profiles(id) on delete cascade,
  event_type text not null check (char_length(event_type) between 1 and 80),
  payload jsonb not null default '{}'::jsonb,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_profile_id uuid not null references public.profiles(id) on delete restrict,
  subject_profile_id uuid references public.profiles(id) on delete set null,
  request_id uuid references public.service_requests(id) on delete set null,
  reason text not null check (char_length(reason) between 1 and 3000),
  status text not null default 'open' check (status in ('open', 'investigating', 'resolved', 'dismissed')),
  assigned_admin_profile_id uuid references public.profiles(id) on delete set null,
  resolution_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_profile_id uuid references public.profiles(id) on delete set null,
  action text not null check (char_length(action) between 1 and 100),
  entity_type text not null check (char_length(entity_type) between 1 and 100),
  entity_id uuid,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table public.payment_webhook_events (
  id uuid primary key default gen_random_uuid(),
  provider text not null check (provider in ('mercado_pago')),
  provider_event_id text not null,
  event_type text not null,
  payment_id uuid references public.payments(id) on delete set null,
  payload_hash text not null,
  status text not null default 'received' check (status in ('received', 'processed', 'ignored', 'failed')),
  received_at timestamptz not null default now(),
  processed_at timestamptz,
  unique (provider, provider_event_id)
);

create table public.outbox_events (
  id uuid primary key default gen_random_uuid(),
  event_type text not null check (char_length(event_type) between 1 and 100),
  aggregate_id uuid not null,
  payload jsonb not null default '{}'::jsonb,
  idempotency_key text not null unique,
  status public.outbox_status not null default 'pending',
  attempts smallint not null default 0 check (attempts >= 0),
  available_at timestamptz not null default now(),
  locked_at timestamptz,
  processed_at timestamptz,
  last_error text,
  created_at timestamptz not null default now()
);

create or replace function public.current_profile_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select p.id
  from public.profiles p
  where p.auth_user_id = (select auth.uid())
    and p.status = 'active'
  limit 1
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
    where p.id = p_profile_id
      and p.role = 'professional'
      and p.status = 'active'
  )
$$;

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
      and p.role = 'admin'
      and p.status = 'active'
  )
$$;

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
begin
  if new.raw_user_meta_data ->> 'account_type' = 'professional' then
    v_role := 'professional';
  end if;

  v_display_name := coalesce(
    nullif(left(new.raw_user_meta_data ->> 'display_name', 100), ''),
    nullif(split_part(coalesce(new.email, ''), '@', 1), ''),
    'Usuario'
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
    values (
      v_profile_id,
      coalesce(
        nullif(left(new.raw_user_meta_data ->> 'business_name', 140), ''),
        v_display_name
      )
    )
    on conflict (profile_id) do nothing;
  end if;

  return new;
end;
$$;

create trigger on_auth_user_synced
after insert or update of email, phone, raw_user_meta_data on auth.users
for each row execute function public.handle_new_auth_user();

create or replace function public.ensure_professional_wallet()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.credit_wallets (professional_profile_id)
  values (new.profile_id)
  on conflict (professional_profile_id) do nothing;
  return new;
end;
$$;

create trigger professional_wallet_after_profile
after insert on public.professional_details
for each row execute function public.ensure_professional_wallet();

create or replace function public.protect_profile_privileges()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (
       new.role is distinct from old.role
       or new.status is distinct from old.status
       or new.auth_user_id is distinct from old.auth_user_id
     )
     and not public.is_active_admin()
     and auth.uid() is not null then
    raise exception 'role/status changes require an administrator';
  end if;
  return new;
end;
$$;

create trigger protect_profile_privileges
before update on public.profiles
for each row execute function public.protect_profile_privileges();

create or replace function public.reject_ledger_mutation()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'credit transactions are immutable; create a compensating transaction';
end;
$$;

create trigger credit_transactions_are_immutable
before update or delete on public.credit_transactions
for each row execute function public.reject_ledger_mutation();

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
    where p.id = v_profile_id and p.role = 'professional' and p.status = 'active'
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

  return query select v_unlock_id, v_balance;
end;
$$;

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
    where p.id = v_profile_id and p.role = 'professional' and p.status = 'active'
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
    where p.id = v_profile_id and p.role = 'professional' and p.status = 'active'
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
    where p.id = v_profile_id and p.role = 'customer' and p.status = 'active'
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

create or replace function public.cancel_service_request(p_request_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_profile_id uuid := public.current_profile_id();
  v_request_id uuid;
begin
  if v_profile_id is null then
    raise exception 'authenticated account required';
  end if;

  update public.service_requests r
  set status = 'cancelled'
  where r.id = p_request_id
    and r.customer_profile_id = v_profile_id
    and r.status in ('draft', 'open')
  returning r.id into v_request_id;

  if not found then
    select r.id into v_request_id
    from public.service_requests r
    where r.id = p_request_id
      and r.customer_profile_id = v_profile_id
      and r.status = 'cancelled';
    if not found then
      raise exception 'request cannot be cancelled';
    end if;
  end if;

  return v_request_id;
end;
$$;

create or replace function public.choose_proposal(p_proposal_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_profile_id uuid := public.current_profile_id();
  v_request_id uuid;
  v_customer_id uuid;
  v_professional_id uuid;
  v_status public.request_status;
  v_selected_id uuid;
  v_conversation_id uuid;
begin
  if v_profile_id is null then
    raise exception 'authenticated customer account required';
  end if;

  select p.request_id, p.professional_profile_id
  into v_request_id, v_professional_id
  from public.proposals p
  where p.id = p_proposal_id and p.status = 'sent';

  if not found then
    raise exception 'proposal is unavailable';
  end if;

  if not exists (
    select 1 from public.contact_unlocks u
    where u.request_id = v_request_id
      and u.professional_profile_id = v_professional_id
  ) then
    raise exception 'proposal is not backed by a contact unlock';
  end if;

  select r.customer_profile_id, r.status, r.selected_professional_profile_id
  into v_customer_id, v_status, v_selected_id
  from public.service_requests r
  where r.id = v_request_id
  for update;

  if v_customer_id <> v_profile_id or v_status <> 'open' or v_selected_id is not null then
    raise exception 'proposal cannot be selected';
  end if;

  update public.proposals
  set status = case when id = p_proposal_id then 'accepted' else 'declined' end
  where request_id = v_request_id and status = 'sent';

  update public.service_requests
  set selected_professional_profile_id = v_professional_id
  where id = v_request_id;

  insert into public.conversations (request_id, customer_profile_id, professional_profile_id)
  values (v_request_id, v_customer_id, v_professional_id)
  on conflict (request_id, professional_profile_id) do update
    set request_id = excluded.request_id
  returning id into v_conversation_id;

  insert into public.outbox_events (event_type, aggregate_id, payload, idempotency_key)
  values ('proposal.accepted', v_request_id, jsonb_build_object('professional_profile_id', v_professional_id),
          'proposal-accepted:' || p_proposal_id::text)
  on conflict (idempotency_key) do nothing;

  return v_conversation_id;
end;
$$;

create or replace function public.confirm_service_completion(
  p_request_id uuid,
  p_professional_profile_id uuid
)
returns timestamptz
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_profile_id uuid := public.current_profile_id();
  v_customer_id uuid;
  v_selected_professional_id uuid;
  v_request_state public.request_status;
  v_customer_confirmed_at timestamptz;
  v_professional_confirmed_at timestamptz;
  v_completed_at timestamptz;
begin
  if v_profile_id is null then
    raise exception 'authenticated account required';
  end if;

  select r.customer_profile_id, r.selected_professional_profile_id, r.status
  into v_customer_id, v_selected_professional_id, v_request_state
  from public.service_requests r
  where r.id = p_request_id
  for update;

  if not found
     or v_selected_professional_id is distinct from p_professional_profile_id
     or v_profile_id not in (v_customer_id, v_selected_professional_id) then
    raise exception 'completion confirmation is not authorized';
  end if;

  if v_request_state = 'completed' then
    select c.completed_at into v_completed_at
    from public.service_completions c
    where c.request_id = p_request_id
      and c.customer_profile_id = v_customer_id
      and c.professional_profile_id = v_selected_professional_id;
    if found then
      return v_completed_at;
    end if;
  end if;

  if v_request_state <> 'open' then
    raise exception 'request is not awaiting completion';
  end if;

  insert into public.service_completions (
    request_id,
    customer_profile_id,
    professional_profile_id,
    customer_confirmed_at,
    professional_confirmed_at
  )
  values (
    p_request_id,
    v_customer_id,
    v_selected_professional_id,
    case when v_profile_id = v_customer_id then now() else null end,
    case when v_profile_id = v_selected_professional_id then now() else null end
  )
  on conflict (request_id) do update
  set customer_confirmed_at = case
        when v_profile_id = v_customer_id
        then coalesce(public.service_completions.customer_confirmed_at, now())
        else public.service_completions.customer_confirmed_at
      end,
      professional_confirmed_at = case
        when v_profile_id = v_selected_professional_id
        then coalesce(public.service_completions.professional_confirmed_at, now())
        else public.service_completions.professional_confirmed_at
      end
  where public.service_completions.customer_profile_id = v_customer_id
    and public.service_completions.professional_profile_id = v_selected_professional_id;

  select c.customer_confirmed_at, c.professional_confirmed_at, c.completed_at
  into v_customer_confirmed_at, v_professional_confirmed_at, v_completed_at
  from public.service_completions c
  where c.request_id = p_request_id
  for update;

  if not found then
    raise exception 'completion record does not match the selected participants';
  end if;

  if v_customer_confirmed_at is not null and v_professional_confirmed_at is not null then
    v_completed_at := coalesce(v_completed_at, now());
    update public.service_completions
    set completed_at = v_completed_at
    where request_id = p_request_id;
    update public.service_requests
    set status = 'completed',
        completed_at = v_completed_at
    where id = p_request_id;
  end if;

  return v_completed_at;
end;
$$;

create or replace function public.record_confirmed_payment(
  p_payment_id uuid,
  p_provider_event_id text,
  p_provider_payment_id text,
  p_payload_hash text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_professional_id uuid;
  v_payment_status public.payment_status;
  v_credits integer;
  v_wallet_balance integer;
  v_event_id uuid;
begin
  select p.professional_profile_id, p.status, p.credits_snapshot
  into v_professional_id, v_payment_status, v_credits
  from public.payments p
  where p.id = p_payment_id
    and p.provider = 'mercado_pago'
    and p.provider_payment_id = p_provider_payment_id
  for update;

  if not found then
    raise exception 'payment reference does not match';
  end if;

  insert into public.payment_webhook_events (
    provider, provider_event_id, event_type, payment_id, payload_hash
  )
  values ('mercado_pago', p_provider_event_id, 'payment.approved', p_payment_id, p_payload_hash)
  on conflict (provider, provider_event_id) do nothing
  returning id into v_event_id;

  if not found then
    return p_payment_id;
  end if;

  if v_payment_status = 'approved' then
    update public.payment_webhook_events
    set status = 'processed', processed_at = now()
    where id = v_event_id;
    return p_payment_id;
  end if;

  if v_payment_status <> 'pending' then
    update public.payment_webhook_events
    set status = 'ignored', processed_at = now()
    where id = v_event_id;
    return null;
  end if;

  select w.balance into v_wallet_balance
  from public.credit_wallets w
  where w.professional_profile_id = v_professional_id
  for update;

  if not found then
    raise exception 'credit wallet not found';
  end if;

  update public.credit_wallets
  set balance = balance + v_credits,
      updated_at = now()
  where professional_profile_id = v_professional_id
  returning balance into v_wallet_balance;

  update public.payments
  set status = 'approved',
      confirmed_at = now()
  where id = p_payment_id;

  insert into public.credit_transactions (
    professional_profile_id,
    payment_id,
    transaction_type,
    credits_delta,
    balance_after,
    reference_type,
    reference_id,
    idempotency_key
  )
  values (
    v_professional_id,
    p_payment_id,
    'purchase',
    v_credits,
    v_wallet_balance,
    'payment',
    p_payment_id,
    'payment:' || p_payment_id::text
  );

  update public.payment_webhook_events
  set status = 'processed', processed_at = now()
  where id = v_event_id;

  insert into public.outbox_events (event_type, aggregate_id, payload, idempotency_key)
  values (
    'payment.confirmed',
    p_payment_id,
    jsonb_build_object('professional_profile_id', v_professional_id),
    'payment-confirmed:' || p_payment_id::text
  )
  on conflict (idempotency_key) do nothing;

  return p_payment_id;
end;
$$;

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

create index service_categories_parent_idx on public.service_categories(parent_id);
create index category_questions_category_active_idx on public.category_questions(category_id, active, sort_order);
create index professional_categories_category_idx on public.professional_categories(category_id);
create index professional_service_areas_professional_idx on public.professional_service_areas(professional_profile_id, active);
create index professional_service_areas_city_idx on public.professional_service_areas(city_id, active);
create index professional_service_areas_center_gist on public.professional_service_areas using gist(center);
create index professional_media_profile_idx on public.professional_media(professional_profile_id, public_opt_in, sort_order);
create index service_requests_customer_created_idx on public.service_requests(customer_profile_id, created_at desc);
create index service_requests_category_status_idx on public.service_requests(category_id, status, created_at desc);
create index service_requests_city_status_idx on public.service_requests(city_id, status, created_at desc);
create index request_locations_location_gist on public.request_locations using gist(location);
create index request_media_request_idx on public.request_media(request_id, created_at);
create index request_media_uploader_idx on public.request_media(uploader_profile_id);
create index opportunity_matches_professional_status_idx on public.opportunity_matches(professional_profile_id, status, offered_at desc);
create index opportunity_matches_request_idx on public.opportunity_matches(request_id);
create index credit_packages_active_order_idx on public.credit_packages(active, sort_order);
create index credit_pricing_rules_active_priority_idx on public.credit_pricing_rules(active, priority desc);
create index payments_professional_created_idx on public.payments(professional_profile_id, created_at desc);
create index payments_status_created_idx on public.payments(status, created_at);
create index credit_transactions_wallet_created_idx on public.credit_transactions(professional_profile_id, created_at desc);
create index credit_transactions_payment_idx on public.credit_transactions(payment_id);
create index contact_unlocks_professional_created_idx on public.contact_unlocks(professional_profile_id, created_at desc);
create index contact_unlocks_request_idx on public.contact_unlocks(request_id);
create index service_completions_customer_idx on public.service_completions(customer_profile_id, created_at desc);
create index service_completions_professional_idx on public.service_completions(professional_profile_id, created_at desc);
create index proposals_request_status_idx on public.proposals(request_id, status, created_at);
create index proposals_professional_created_idx on public.proposals(professional_profile_id, created_at desc);
create index conversations_customer_created_idx on public.conversations(customer_profile_id, created_at desc);
create index conversations_professional_created_idx on public.conversations(professional_profile_id, created_at desc);
create index messages_conversation_created_idx on public.messages(conversation_id, created_at);
create index reviews_professional_status_created_idx on public.reviews(professional_profile_id, status, created_at desc);
create index reviews_request_idx on public.reviews(request_id);
create index professional_verifications_profile_status_idx on public.professional_verifications(professional_profile_id, status);
create index notifications_recipient_created_idx on public.notifications(recipient_profile_id, created_at desc);
create index reports_status_created_idx on public.reports(status, created_at);
create index reports_reporter_created_idx on public.reports(reporter_profile_id, created_at desc);
create index audit_logs_actor_created_idx on public.audit_logs(actor_profile_id, created_at desc);
create index audit_logs_entity_idx on public.audit_logs(entity_type, entity_id, created_at desc);
create index payment_webhook_events_status_received_idx on public.payment_webhook_events(status, received_at);
create index outbox_events_status_available_idx on public.outbox_events(status, available_at);

create trigger profiles_touch_updated_at before update on public.profiles
for each row execute function public.touch_updated_at();
create trigger cities_touch_updated_at before update on public.cities
for each row execute function public.touch_updated_at();
create trigger categories_touch_updated_at before update on public.service_categories
for each row execute function public.touch_updated_at();
create trigger questions_touch_updated_at before update on public.category_questions
for each row execute function public.touch_updated_at();
create trigger professional_details_touch_updated_at before update on public.professional_details
for each row execute function public.touch_updated_at();
create trigger professional_areas_touch_updated_at before update on public.professional_service_areas
for each row execute function public.touch_updated_at();
create trigger service_requests_touch_updated_at before update on public.service_requests
for each row execute function public.touch_updated_at();
create trigger request_locations_touch_updated_at before update on public.request_locations
for each row execute function public.touch_updated_at();
create trigger credit_packages_touch_updated_at before update on public.credit_packages
for each row execute function public.touch_updated_at();
create trigger credit_wallets_touch_updated_at before update on public.credit_wallets
for each row execute function public.touch_updated_at();
create trigger service_completions_touch_updated_at before update on public.service_completions
for each row execute function public.touch_updated_at();
create trigger payments_touch_updated_at before update on public.payments
for each row execute function public.touch_updated_at();
create trigger proposals_touch_updated_at before update on public.proposals
for each row execute function public.touch_updated_at();
create trigger verifications_touch_updated_at before update on public.professional_verifications
for each row execute function public.touch_updated_at();
create trigger reports_touch_updated_at before update on public.reports
for each row execute function public.touch_updated_at();

alter table public.profiles enable row level security;
alter table public.private_contacts enable row level security;
alter table public.cities enable row level security;
alter table public.service_categories enable row level security;
alter table public.category_questions enable row level security;
alter table public.professional_details enable row level security;
alter table public.professional_categories enable row level security;
alter table public.professional_service_areas enable row level security;
alter table public.professional_media enable row level security;
alter table public.service_requests enable row level security;
alter table public.request_locations enable row level security;
alter table public.request_media enable row level security;
alter table public.opportunity_matches enable row level security;
alter table public.credit_packages enable row level security;
alter table public.credit_pricing_rules enable row level security;
alter table public.credit_wallets enable row level security;
alter table public.payments enable row level security;
alter table public.credit_transactions enable row level security;
alter table public.contact_unlocks enable row level security;
alter table public.service_completions enable row level security;
alter table public.proposals enable row level security;
alter table public.conversations enable row level security;
alter table public.messages enable row level security;
alter table public.reviews enable row level security;
alter table public.professional_verifications enable row level security;
alter table public.notifications enable row level security;
alter table public.reports enable row level security;
alter table public.audit_logs enable row level security;
alter table public.payment_webhook_events enable row level security;
alter table public.outbox_events enable row level security;

create policy profiles_read_own_or_admin on public.profiles
for select to authenticated
using (auth_user_id = (select auth.uid()) or public.is_active_admin());
create policy profiles_update_own_or_admin on public.profiles
for update to authenticated
using (auth_user_id = (select auth.uid()) or public.is_active_admin())
with check (auth_user_id = (select auth.uid()) or public.is_active_admin());

create policy private_contacts_read_own_or_admin on public.private_contacts
for select to authenticated
using (
  profile_id = (select public.current_profile_id())
  or public.is_active_admin()
);
create policy cities_read_active on public.cities
for select to anon, authenticated
using (active or public.is_active_admin());
create policy cities_admin_manage on public.cities
for all to authenticated
using (public.is_active_admin())
with check (public.is_active_admin());

create policy categories_read_active on public.service_categories
for select to anon, authenticated
using (active or public.is_active_admin());
create policy categories_admin_manage on public.service_categories
for all to authenticated
using (public.is_active_admin())
with check (public.is_active_admin());

create policy category_questions_read_active on public.category_questions
for select to anon, authenticated
using (
  active
  and exists (
    select 1 from public.service_categories c
    where c.id = category_id and c.active
  )
  or public.is_active_admin()
);
create policy category_questions_admin_manage on public.category_questions
for all to authenticated
using (public.is_active_admin())
with check (public.is_active_admin());

create policy professional_details_public_read on public.professional_details
for select to anon, authenticated
using (public.is_active_professional(profile_id));
create policy professional_details_owner_insert on public.professional_details
for insert to authenticated
with check (
  profile_id = (select public.current_profile_id())
  and exists (
    select 1 from public.profiles p
    where p.id = profile_id and p.role = 'professional' and p.status = 'active'
  )
);
create policy professional_details_owner_update on public.professional_details
for update to authenticated
using (profile_id = (select public.current_profile_id()) or public.is_active_admin())
with check (profile_id = (select public.current_profile_id()) or public.is_active_admin());

create policy professional_categories_public_read on public.professional_categories
for select to anon, authenticated
using (public.is_active_professional(professional_profile_id));
create policy professional_categories_owner_manage on public.professional_categories
for all to authenticated
using (professional_profile_id = (select public.current_profile_id()) or public.is_active_admin())
with check (professional_profile_id = (select public.current_profile_id()) or public.is_active_admin());

create policy service_areas_owner_manage on public.professional_service_areas
for all to authenticated
using (professional_profile_id = (select public.current_profile_id()) or public.is_active_admin())
with check (professional_profile_id = (select public.current_profile_id()) or public.is_active_admin());

create policy professional_media_public_read on public.professional_media
for select to anon, authenticated
using (
  public_opt_in
  and public.is_active_professional(professional_profile_id)
);
create policy professional_media_owner_manage on public.professional_media
for all to authenticated
using (professional_profile_id = (select public.current_profile_id()) or public.is_active_admin())
with check (professional_profile_id = (select public.current_profile_id()) or public.is_active_admin());

create policy service_requests_customer_read on public.service_requests
for select to authenticated
using (customer_profile_id = (select public.current_profile_id()) or public.is_active_admin());
create policy service_requests_customer_insert on public.service_requests
for insert to authenticated
with check (
  customer_profile_id = (select public.current_profile_id())
  and status = 'draft'
  and published_at is null
  and completed_at is null
  and exists (
    select 1 from public.profiles p
    where p.id = customer_profile_id and p.role = 'customer' and p.status = 'active'
  )
);
create policy service_requests_admin_update on public.service_requests
for update to authenticated
using (public.is_active_admin())
with check (public.is_active_admin());

create policy request_locations_customer_read on public.request_locations
for select to authenticated
using (
  exists (
    select 1 from public.service_requests r
    where r.id = request_id
      and (r.customer_profile_id = (select public.current_profile_id()) or public.is_active_admin())
  )
);
create policy request_locations_customer_manage on public.request_locations
for all to authenticated
using (
  exists (
    select 1 from public.service_requests r
    where r.id = request_id
      and (r.customer_profile_id = (select public.current_profile_id()) or public.is_active_admin())
  )
)
with check (
  exists (
    select 1 from public.service_requests r
    where r.id = request_id
      and (r.customer_profile_id = (select public.current_profile_id()) or public.is_active_admin())
  )
);

create policy request_media_customer_read on public.request_media
for select to authenticated
using (
  uploader_profile_id = (select public.current_profile_id())
  or public.is_active_admin()
  or exists (
    select 1 from public.contact_unlocks u
    where u.request_id = request_id
      and u.professional_profile_id = (select public.current_profile_id())
  )
);
create policy request_media_customer_insert on public.request_media
for insert to authenticated
with check (
  uploader_profile_id = (select public.current_profile_id())
  and exists (
    select 1 from public.service_requests r
    where r.id = request_id and r.customer_profile_id = uploader_profile_id
  )
);
create policy request_media_customer_delete on public.request_media
for delete to authenticated
using (
  uploader_profile_id = (select public.current_profile_id())
  or public.is_active_admin()
);

create policy opportunity_matches_professional_read on public.opportunity_matches
for select to authenticated
using (professional_profile_id = (select public.current_profile_id()) or public.is_active_admin());

create policy credit_packages_read_active on public.credit_packages
for select to anon, authenticated
using (active or public.is_active_admin());
create policy credit_packages_admin_manage on public.credit_packages
for all to authenticated
using (public.is_active_admin())
with check (public.is_active_admin());

create policy credit_pricing_rules_admin_manage on public.credit_pricing_rules
for all to authenticated
using (public.is_active_admin())
with check (public.is_active_admin());

create policy credit_wallets_owner_read on public.credit_wallets
for select to authenticated
using (professional_profile_id = (select public.current_profile_id()) or public.is_active_admin());

create policy payments_owner_read on public.payments
for select to authenticated
using (professional_profile_id = (select public.current_profile_id()) or public.is_active_admin());

create policy credit_transactions_owner_read on public.credit_transactions
for select to authenticated
using (professional_profile_id = (select public.current_profile_id()) or public.is_active_admin());

create policy contact_unlocks_participant_read on public.contact_unlocks
for select to authenticated
using (
  professional_profile_id = (select public.current_profile_id())
  or exists (
    select 1 from public.service_requests r
    where r.id = request_id and r.customer_profile_id = (select public.current_profile_id())
  )
  or public.is_active_admin()
);

create policy service_completions_participant_read on public.service_completions
for select to authenticated
using (
  customer_profile_id = (select public.current_profile_id())
  or professional_profile_id = (select public.current_profile_id())
  or public.is_active_admin()
);

create policy proposals_participant_read on public.proposals
for select to authenticated
using (
  professional_profile_id = (select public.current_profile_id())
  or exists (
    select 1 from public.service_requests r
    where r.id = request_id and r.customer_profile_id = (select public.current_profile_id())
  )
  or public.is_active_admin()
);
create policy proposals_unlocked_professional_insert on public.proposals
for insert to authenticated
with check (
  professional_profile_id = (select public.current_profile_id())
  and exists (
    select 1 from public.contact_unlocks u
    where u.request_id = proposals.request_id
      and u.professional_profile_id = proposals.professional_profile_id
  )
  and exists (
    select 1 from public.service_requests r
    where r.id = proposals.request_id and r.status = 'open'
  )
  and status = 'sent'
);
create policy conversations_participant_read on public.conversations
for select to authenticated
using (
  customer_profile_id = (select public.current_profile_id())
  or professional_profile_id = (select public.current_profile_id())
  or public.is_active_admin()
);
create policy conversations_unlocked_insert on public.conversations
for insert to authenticated
with check (
  (
    customer_profile_id = (select public.current_profile_id())
    or professional_profile_id = (select public.current_profile_id())
  )
  and exists (
    select 1 from public.contact_unlocks u
    where u.request_id = conversations.request_id
      and u.professional_profile_id = conversations.professional_profile_id
  )
  and exists (
    select 1 from public.service_requests r
    where r.id = conversations.request_id
      and r.customer_profile_id = conversations.customer_profile_id
  )
);

create policy messages_participant_read on public.messages
for select to authenticated
using (
  exists (
    select 1 from public.conversations c
    where c.id = conversation_id
      and (
        c.customer_profile_id = (select public.current_profile_id())
        or c.professional_profile_id = (select public.current_profile_id())
        or public.is_active_admin()
      )
  )
);
create policy messages_participant_insert on public.messages
for insert to authenticated
with check (
  sender_profile_id = (select public.current_profile_id())
  and exists (
    select 1 from public.conversations c
    where c.id = conversation_id
      and (
        c.customer_profile_id = sender_profile_id
        or c.professional_profile_id = sender_profile_id
      )
  )
);

create policy reviews_read_published on public.reviews
for select to anon, authenticated
using (status = 'published' or author_profile_id = (select public.current_profile_id()) or public.is_active_admin());
create policy reviews_customer_insert on public.reviews
for insert to authenticated
with check (
  author_profile_id = (select public.current_profile_id())
  and status = 'pending'
  and moderated_by_profile_id is null
  and moderated_at is null
  and exists (
    select 1 from public.service_requests r
    where r.id = request_id
      and r.customer_profile_id = author_profile_id
      and r.status = 'completed'
  )
  and exists (
    select 1 from public.contact_unlocks u
    where u.request_id = reviews.request_id
      and u.professional_profile_id = reviews.professional_profile_id
  )
);
create policy reviews_admin_update on public.reviews
for update to authenticated
using (public.is_active_admin())
with check (public.is_active_admin());

create policy verifications_owner_read_insert on public.professional_verifications
for select to authenticated
using (professional_profile_id = (select public.current_profile_id()) or public.is_active_admin());
create policy verifications_owner_insert on public.professional_verifications
for insert to authenticated
with check (
  professional_profile_id = (select public.current_profile_id())
  and status = 'pending'
  and reviewed_by_profile_id is null
  and reviewed_at is null
  and review_note is null
);
create policy verifications_admin_update on public.professional_verifications
for update to authenticated
using (public.is_active_admin())
with check (public.is_active_admin());

create policy notifications_owner_read on public.notifications
for select to authenticated
using (recipient_profile_id = (select public.current_profile_id()) or public.is_active_admin());
create policy notifications_owner_update on public.notifications
for update to authenticated
using (recipient_profile_id = (select public.current_profile_id()))
with check (recipient_profile_id = (select public.current_profile_id()));

create policy reports_owner_read on public.reports
for select to authenticated
using (reporter_profile_id = (select public.current_profile_id()) or public.is_active_admin());
create policy reports_owner_insert on public.reports
for insert to authenticated
with check (
  reporter_profile_id = (select public.current_profile_id())
  and status = 'open'
  and assigned_admin_profile_id is null
  and resolution_note is null
);
create policy reports_admin_update on public.reports
for update to authenticated
using (public.is_active_admin())
with check (public.is_active_admin());

create policy audit_logs_admin_read on public.audit_logs
for select to authenticated
using (public.is_active_admin());
create policy payment_webhook_events_no_user_access on public.payment_webhook_events
for all to anon, authenticated
using (false)
with check (false);
create policy outbox_events_no_user_access on public.outbox_events
for all to anon, authenticated
using (false)
with check (false);

revoke all on all tables in schema public from anon, authenticated;

grant select on public.cities, public.service_categories, public.category_questions,
  public.professional_categories, public.professional_media,
  public.credit_packages to anon, authenticated;
revoke select on public.professional_details from anon, authenticated;
grant select (profile_id, business_name, bio, created_at, updated_at)
  on public.professional_details to anon, authenticated;
grant select (id, professional_profile_id, rating, comment, created_at)
  on public.reviews to anon, authenticated;
grant select on public.profiles to authenticated;
grant update (display_name, avatar_url) on public.profiles to authenticated;
grant select on public.private_contacts to authenticated;
grant select, insert on public.service_requests to authenticated;
grant update on public.service_requests to authenticated;
grant select, insert, update on public.request_locations to authenticated;
grant select, insert, delete on public.request_media to authenticated;
grant select on public.opportunity_matches, public.credit_wallets, public.payments,
  public.credit_transactions, public.contact_unlocks, public.service_completions to authenticated;
grant insert, update, delete on public.cities, public.service_categories,
  public.category_questions, public.credit_packages to authenticated;
grant select, insert on public.professional_details to authenticated;
grant update (business_name, bio) on public.professional_details to authenticated;
grant select, insert, delete on public.professional_categories to authenticated;
grant select, insert, update, delete on public.professional_service_areas,
  public.professional_media to authenticated;
grant select, insert on public.proposals, public.conversations, public.messages,
  public.professional_verifications, public.reports to authenticated;
grant insert on public.reviews to authenticated;
grant update on public.reviews to authenticated;
grant select, update on public.professional_verifications, public.reports to authenticated;
grant select on public.notifications to authenticated;
grant update (read_at) on public.notifications to authenticated;
grant select on public.audit_logs to authenticated;

grant all on all tables in schema public to service_role;
revoke all on public.credit_pricing_rules from anon, authenticated;
revoke insert, update, delete on
  public.cities,
  public.service_categories,
  public.category_questions,
  public.credit_packages
from authenticated;

revoke all on function public.current_profile_id() from public, anon;
revoke all on function public.is_active_professional(uuid) from public;
revoke all on function public.is_active_admin() from public;
revoke all on function public.handle_new_auth_user() from public, anon, authenticated;
revoke all on function public.ensure_professional_wallet() from public, anon, authenticated;
revoke all on function public.protect_profile_privileges() from public, anon, authenticated;
revoke all on function public.reject_ledger_mutation() from public, anon, authenticated;
revoke all on function public.unlock_opportunity(uuid) from public, anon;
revoke all on function public.get_unlocked_customer_contact(uuid) from public, anon;
revoke all on function public.list_my_opportunities(integer) from public, anon;
revoke all on function public.publish_service_request(uuid) from public, anon;
revoke all on function public.create_service_request(uuid, uuid, text, text, text, text, double precision, double precision, text, text, text, text) from public, anon;
revoke all on function public.cancel_service_request(uuid) from public, anon;
revoke all on function public.choose_proposal(uuid) from public, anon;
revoke all on function public.confirm_service_completion(uuid, uuid) from public, anon;
revoke all on function public.record_confirmed_payment(uuid, text, text, text) from public, anon, authenticated;
revoke all on function public.admin_adjust_credits(uuid, integer, text, text) from public, anon;
grant execute on function public.current_profile_id() to authenticated;
grant execute on function public.is_active_professional(uuid) to anon, authenticated;
grant execute on function public.is_active_admin() to anon, authenticated;
grant execute on function public.unlock_opportunity(uuid) to authenticated;
grant execute on function public.get_unlocked_customer_contact(uuid) to authenticated;
grant execute on function public.list_my_opportunities(integer) to authenticated;
grant execute on function public.publish_service_request(uuid) to authenticated;
grant execute on function public.create_service_request(uuid, uuid, text, text, text, text, double precision, double precision, text, text, text, text) to authenticated;
grant execute on function public.cancel_service_request(uuid) to authenticated;
grant execute on function public.choose_proposal(uuid) to authenticated;
grant execute on function public.confirm_service_completion(uuid, uuid) to authenticated;
grant execute on function public.record_confirmed_payment(uuid, text, text, text) to service_role;
grant execute on function public.admin_adjust_credits(uuid, integer, text, text) to authenticated;

-- Financial, contact-unlock, webhook and outbox tables are accessible only
-- to trusted server-side code through the service_role.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('profile-media', 'profile-media', false, 8388608, array['image/jpeg', 'image/png', 'image/webp']),
  ('professional-portfolio', 'professional-portfolio', false, 8388608, array['image/jpeg', 'image/png', 'image/webp']),
  ('request-media', 'request-media', false, 8388608, array['image/jpeg', 'image/png', 'image/webp']),
  ('verification-documents', 'verification-documents', false, 10485760, array['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])
on conflict (id) do update
set public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

create policy profile_media_owner_manage on storage.objects
for all to authenticated
using (
  bucket_id = 'profile-media'
  and (
    split_part(name, '/', 1) = (select public.current_profile_id())::text
    or public.is_active_admin()
  )
)
with check (
  bucket_id = 'profile-media'
  and (
    split_part(name, '/', 1) = (select public.current_profile_id())::text
    or public.is_active_admin()
  )
);

create policy professional_portfolio_read_authorized on storage.objects
for select to anon, authenticated
using (
  bucket_id = 'professional-portfolio'
  and (
    exists (
      select 1
      from public.professional_media media
      where media.storage_path = name
        and media.public_opt_in
        and public.is_active_professional(media.professional_profile_id)
    )
    or (
      (select auth.uid()) is not null
      and split_part(name, '/', 1) = (select public.current_profile_id())::text
    )
    or public.is_active_admin()
  )
);

create policy professional_portfolio_owner_manage on storage.objects
for all to authenticated
using (
  bucket_id = 'professional-portfolio'
  and (
    split_part(name, '/', 1) = (select public.current_profile_id())::text
    or public.is_active_admin()
  )
)
with check (
  bucket_id = 'professional-portfolio'
  and (
    split_part(name, '/', 1) = (select public.current_profile_id())::text
    or public.is_active_admin()
  )
);

create policy request_media_read_authorized on storage.objects
for select to authenticated
using (
  bucket_id = 'request-media'
  and exists (
    select 1
    from public.request_media media
    where media.storage_path = name
  )
);

create policy request_media_owner_insert on storage.objects
for insert to authenticated
with check (
  bucket_id = 'request-media'
  and split_part(name, '/', 1) = (select public.current_profile_id())::text
  and exists (
    select 1
    from public.service_requests request
    where request.id::text = split_part(name, '/', 2)
      and request.customer_profile_id = (select public.current_profile_id())
  )
);

create policy request_media_owner_delete on storage.objects
for delete to authenticated
using (
  bucket_id = 'request-media'
  and (
    public.is_active_admin()
    or exists (
      select 1
      from public.service_requests request
      where request.id::text = split_part(name, '/', 2)
        and request.customer_profile_id = (select public.current_profile_id())
    )
  )
);

create policy verification_documents_owner_read on storage.objects
for select to authenticated
using (
  bucket_id = 'verification-documents'
  and (
    split_part(name, '/', 1) = (select public.current_profile_id())::text
    or public.is_active_admin()
  )
);

create policy verification_documents_professional_insert on storage.objects
for insert to authenticated
with check (
  bucket_id = 'verification-documents'
  and split_part(name, '/', 1) = (select public.current_profile_id())::text
  and exists (
    select 1
    from public.professional_details details
    where details.profile_id = (select public.current_profile_id())
  )
);

create policy verification_documents_owner_delete on storage.objects
for delete to authenticated
using (
  bucket_id = 'verification-documents'
  and (
    split_part(name, '/', 1) = (select public.current_profile_id())::text
    or public.is_active_admin()
  )
);

create or replace function public.enforce_request_media_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_customer_profile_id uuid;
  v_request_status public.request_status;
  v_media_count integer;
begin
  select request.customer_profile_id, request.status
  into v_customer_profile_id, v_request_status
  from public.service_requests request
  where request.id = new.request_id
  for update;

  if not found then
    raise exception 'service request not found'
      using errcode = '23503';
  end if;

  if new.uploader_profile_id <> v_customer_profile_id then
    raise exception 'only the request owner may upload media'
      using errcode = '42501';
  end if;

  if v_request_status not in ('draft', 'open') then
    raise exception 'media can only be added to active requests'
      using errcode = '23514';
  end if;

  select count(*)
  into v_media_count
  from public.request_media media
  where media.request_id = new.request_id;

  if v_media_count >= 5 then
    raise exception 'a service request can contain at most five images'
      using errcode = '23514';
  end if;

  return new;
end;
$$;

revoke all on function public.enforce_request_media_limit() from public, anon, authenticated;

create trigger enforce_request_media_limit
before insert on public.request_media
for each row execute function public.enforce_request_media_limit();
