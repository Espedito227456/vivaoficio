-- Rate limiting hardening.
--
-- Before this migration, public.rate_limit_logs had no RLS, no policies and
-- no explicit revoke/grant, and the API routes enforced limits with a
-- fail-open count-then-insert sequence that direct PostgREST calls (RPCs or
-- table inserts) could bypass entirely.
--
-- Design:
--   * rate_limit_logs becomes deny-all for anon/authenticated (RLS enabled,
--     no policies, all privileges revoked). Only the table owner / definer
--     functions below and service_role can touch it.
--   * public.consume_rate_limit() is the single, atomic check-and-record
--     primitive. It serializes per (profile, endpoint) with a transaction
--     advisory lock, so concurrent requests cannot all pass the count check,
--     and different users never block each other. It is not executable by
--     anon/authenticated, so it cannot be called (or probed) via PostgREST.
--   * BEFORE INSERT triggers enforce the limit inside the database, in the
--     same transaction as the protected write. This covers the API routes,
--     direct RPC calls (create_service_request,
--     reserve_request_media_upload) and direct table inserts alike, and is
--     fail-closed by construction: if the limit is exceeded (or the check
--     itself errors), the transaction aborts and nothing is written.
--   * Limits are unchanged from the previous route-level checks:
--     10 creations per profile per 5 minutes, per endpoint.
--   * Inserts with no authenticated profile (service_role, seed, admin jobs
--     acting for someone else) skip the limit: current_profile_id() is null
--     or differs from the row owner in those paths.

-- 1. Lock down the logs table: no client role may read, insert, update or
--    delete rate-limit records, so limits cannot be reset by deleting rows.
alter table public.rate_limit_logs enable row level security;
revoke all on public.rate_limit_logs from public, anon, authenticated;

comment on table public.rate_limit_logs is
  'Rate-limit consumption records. Deny-all for anon/authenticated; written only by public.consume_rate_limit() via triggers.';

-- Supports the window count in consume_rate_limit().
create index if not exists rate_limit_logs_profile_endpoint_created_idx
  on public.rate_limit_logs (profile_id, endpoint, created_at desc);

-- 2. Atomic consume primitive. Returns true and records the consumption when
--    under the limit; returns false (recording nothing) when the limit is
--    reached. Invalid parameters raise, so callers fail closed.
create or replace function public.consume_rate_limit(
  p_profile_id uuid,
  p_endpoint text,
  p_limit integer,
  p_window interval
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  if p_profile_id is null
     or p_endpoint is null
     or char_length(trim(p_endpoint)) = 0
     or p_limit is null
     or p_limit <= 0
     or p_window is null
     or p_window <= interval '0' then
    raise exception 'invalid rate limit parameters';
  end if;

  -- Serialize check-and-insert per profile+endpoint for this transaction.
  -- Hash collisions only cause brief extra serialization, never incorrect
  -- counts, because the count below filters by the exact profile/endpoint.
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(p_profile_id::text || ':' || p_endpoint, 0)
  );

  select count(*)
    into v_count
    from public.rate_limit_logs logs
   where logs.profile_id = p_profile_id
     and logs.endpoint = p_endpoint
     and logs.created_at > now() - p_window;

  if v_count >= p_limit then
    return false;
  end if;

  insert into public.rate_limit_logs (profile_id, endpoint)
  values (p_profile_id, p_endpoint);

  return true;
end;
$$;

revoke all on function public.consume_rate_limit(uuid, text, integer, interval)
  from public, anon, authenticated;

comment on function public.consume_rate_limit(uuid, text, integer, interval) is
  'Internal atomic rate-limit check-and-record. Not executable by client roles; called only from enforcement triggers.';

-- 3. Enforcement triggers (the single point every write path crosses).

create or replace function public.enforce_service_request_rate_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Only self-service creation is limited. Inserts without an authenticated
  -- profile (service_role/seed) or for a different customer (admin tooling)
  -- are not charged to anyone's quota.
  if new.customer_profile_id is distinct from public.current_profile_id() then
    return new;
  end if;

  if not public.consume_rate_limit(
    new.customer_profile_id, 'create_service_request', 10, interval '5 minutes'
  ) then
    raise exception 'rate_limit_exceeded' using errcode = '54000';
  end if;

  return new;
end;
$$;

revoke all on function public.enforce_service_request_rate_limit()
  from public, anon, authenticated;

drop trigger if exists service_requests_rate_limit on public.service_requests;
create trigger service_requests_rate_limit
  before insert on public.service_requests
  for each row execute function public.enforce_service_request_rate_limit();

create or replace function public.enforce_request_media_rate_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- A row is inserted only for a genuinely new reservation: idempotent
  -- retries of reserve_request_media_upload return the existing reservation
  -- without inserting, so legitimate retries never consume quota.
  if new.uploader_profile_id is distinct from public.current_profile_id() then
    return new;
  end if;

  if not public.consume_rate_limit(
    new.uploader_profile_id, 'upload_request_media', 10, interval '5 minutes'
  ) then
    raise exception 'rate_limit_exceeded' using errcode = '54000';
  end if;

  return new;
end;
$$;

revoke all on function public.enforce_request_media_rate_limit()
  from public, anon, authenticated;

drop trigger if exists request_upload_reservations_rate_limit
  on public.request_upload_reservations;
create trigger request_upload_reservations_rate_limit
  before insert on public.request_upload_reservations
  for each row execute function public.enforce_request_media_rate_limit();
