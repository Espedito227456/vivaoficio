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
