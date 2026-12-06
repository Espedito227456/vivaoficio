-- Rate limit logs for API abuse protection
-- Tracks request counts per user/IP per endpoint and time window

create table public.rate_limit_logs (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid references public.profiles(id) on delete set null,
  ip_address text,
  endpoint text not null,
  created_at timestamptz not null default now()
);

comment on table public.rate_limit_logs is 'Logs for rate limiting API endpoints';

create index rate_limit_logs_profile_idx on public.rate_limit_logs(profile_id, created_at);
create index rate_limit_logs_endpoint_idx on public.rate_limit_logs(endpoint, created_at);