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
