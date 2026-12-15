-- Proposal insert policy fix.
--
-- Problem (found by local PostgreSQL validation): the original
-- proposals_unlocked_professional_insert policy (base schema) checked
-- EXISTS over public.service_requests, but the service_requests read
-- policy only exposes rows to the owning customer/admin. Under RLS the
-- professional therefore saw zero rows, the EXISTS was always false, and
-- inserting a proposal after a valid contact unlock was always denied.
--
-- Fix without widening read access to service_requests: a narrow
-- SECURITY DEFINER boolean check that only answers for the session's own
-- profile (any other professional id returns false, so it cannot be used
-- to enumerate other professionals' unlocks or request states), plus a
-- recreated insert policy using it. The base migration is not edited;
-- this corrective migration is idempotent (create or replace function,
-- drop policy if exists + recreate) and safe to apply whether or not a
-- previous partial state exists.
--
-- The function is granted to authenticated because RLS policy
-- expressions execute with the querying user's privileges; the
-- self-profile guard above is what makes that safe. It exposes no
-- request data, only a boolean about the caller's own eligibility.

create or replace function public.can_professional_propose(
  p_request_id uuid,
  p_professional_profile_id uuid
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select
    p_professional_profile_id is not null
    and p_professional_profile_id = public.current_profile_id()
    and exists (
      select 1
        from public.contact_unlocks u
       where u.request_id = p_request_id
         and u.professional_profile_id = p_professional_profile_id
    )
    and exists (
      select 1
        from public.service_requests r
       where r.id = p_request_id
         and r.status = 'open'
         and (r.expires_at is null or r.expires_at > now())
    );
$$;

revoke all on function public.can_professional_propose(uuid, uuid)
  from public, anon;
grant execute on function public.can_professional_propose(uuid, uuid)
  to authenticated;

comment on function public.can_professional_propose(uuid, uuid) is
  'Narrow eligibility check for proposal insert: own profile only, requires contact unlock and open unexpired request; exposes no request data.';

drop policy if exists proposals_unlocked_professional_insert
  on public.proposals;
create policy proposals_unlocked_professional_insert on public.proposals
for insert to authenticated
with check (
  professional_profile_id = (select public.current_profile_id())
  and public.can_professional_propose(request_id, professional_profile_id)
  and status = 'sent'
);
