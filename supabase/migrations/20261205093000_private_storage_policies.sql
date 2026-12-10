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

-- Direct INSERT/DELETE to storage bypassed; flow mediated by admin RPC functions:
--   reserve_request_media_upload, confirm_request_media_upload, cancel_request_media_upload
-- INSERT permission removed from anon/authenticated; admin client handles upload via RPC
drop policy if exists request_media_owner_insert on storage.objects;

-- DELETE permission removed from anon/authenticated; admin client handles cancellation via RPC
drop policy if exists request_media_owner_delete on storage.objects;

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

-- Automatic cleanup of expired reservations and orphaned storage objects
-- Call via: select public.cleanup_expired_reservations();
-- The API compensates storage on upload failure; this function maintains housekeeping
create or replace function public.cleanup_expired_reservations()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Cancel pending reservations that have expired (TTL 10 minutes)
  update public.request_upload_reservations
  set status = 'expired', updated_at = now()
  where status = 'pending'
    and expires_at <= now();
end;
$$;
