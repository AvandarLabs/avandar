insert into
  storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  (
    'data-page-pictures',
    'data-page-pictures',
    false,
    10485760,
    array['image/png', 'image/jpeg', 'image/webp']
  )
on conflict (id) do update
set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "People who can edit a page can read its pictures" on storage.objects;

create policy "People who can edit a page can read its pictures" on storage.objects for
select
  to authenticated using (
    bucket_id = 'data-page-pictures' and
    public.util__auth_user_can_update_resource (
      'data_page'::public.resource_type,
      public.util__data_page_picture_page_id (name)
    ) and
    public.util__auth_user_may_select_data_page (public.util__data_page_picture_page_id (name)) and
    public.data_pages__auth_user_has_draft_grant (public.util__data_page_picture_page_id (name))
  );

drop policy if exists "People who can edit a page can add its pictures" on storage.objects;

create policy "People who can edit a page can add its pictures" on storage.objects for insert to authenticated
with
  check (
    bucket_id = 'data-page-pictures' and
    public.util__auth_user_can_update_resource (
      'data_page'::public.resource_type,
      public.util__data_page_picture_page_id (name)
    ) and
    public.util__auth_user_may_select_data_page (public.util__data_page_picture_page_id (name)) and
    public.data_pages__auth_user_has_draft_grant (public.util__data_page_picture_page_id (name))
  );

drop policy if exists "People who can edit a page can delete its pictures" on storage.objects;

create policy "People who can edit a page can delete its pictures" on storage.objects for delete to authenticated using (
    bucket_id = 'data-page-pictures' and
    public.util__auth_user_can_update_resource (
      'data_page'::public.resource_type,
      public.util__data_page_picture_page_id (name)
    ) and
    public.util__auth_user_may_select_data_page (public.util__data_page_picture_page_id (name)) and
    public.data_pages__auth_user_has_draft_grant (public.util__data_page_picture_page_id (name))
  );

drop trigger if exists tr__objects__guard_draft_picture_insert on storage.objects;

-- Lock the page during the metadata write, including privileged uploads.
create trigger tr__objects__guard_draft_picture_insert
before insert on storage.objects for each row
when (new.bucket_id = 'data-page-pictures')
execute function private.data_pages__guard_draft_picture_insert ();
