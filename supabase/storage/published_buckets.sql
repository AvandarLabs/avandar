-- Storage for published pages: the two buckets and their nine policies.
--
-- `[db.seed] sql_paths` runs this file after all migrations, so it is the last
-- word on these rules for a local database. Every statement can therefore run
-- again. `supabase/schemas/99.storage.sql` holds the same nine policies: change
-- both files together.
--
-- `published` holds what is published to the open internet and
-- `published-private` what is published to a workspace. Both buckets are
-- PRIVATE, because a bucket created with `public = true` is served through a
-- path that never consults the rules on storage.objects.
insert into
  storage.buckets (id, name, public)
values
  ('published', 'published', false),
  (
    'published-private',
    'published-private',
    false
  )
on conflict (id) do update
set
  public = excluded.public;

-- Names an earlier migration gives these rules. They would allow more, or
-- fail, next to the ones below.
drop policy if exists "Anyone can SELECT published datasets" on storage.objects;

drop policy if exists "Anonymous users can SELECT public dashboard datasets" on storage.objects;

drop policy if exists "Authorized users can SELECT published dashboard datasets" on storage.objects;

drop policy if exists "Anonymous users can SELECT public data page datasets" on storage.objects;

create policy "Anonymous users can SELECT public data page datasets" on storage.objects for
select
  to anon using (
    bucket_id = 'published' and
    exists (
      select
        1
      from
        public.data_pages
      where
        data_pages.id = public.util__storage_object_data_page_id (storage.objects.name) and
        data_pages.visibility = 'public'::public.data_page_visibility and
        data_pages.snapshot_revision = public.util__storage_object_snapshot_revision (storage.objects.name)
    )
  );

drop policy if exists "Authorized users can SELECT published data page datasets" on storage.objects;

create policy "Authorized users can SELECT published data page datasets" on storage.objects for
select
  to authenticated using (
    bucket_id = 'published' and
    (
      exists (
        select
          1
        from
          public.data_pages
        where
          data_pages.id = public.util__storage_object_data_page_id (storage.objects.name) and
          data_pages.snapshot_transition_kind in ('publish', 'abort_publish') and
          data_pages.snapshot_transition_revision = public.util__storage_object_snapshot_revision (storage.objects.name) and
          data_pages.snapshot_transition_target_visibility = 'public' and
          public.util__auth_user_can_update_resource (
            'data_page'::public.resource_type,
            data_pages.id
          ) and
          public.util__auth_user_may_select_data_page (data_pages.id)
      ) or
      (
        exists (
          select
            1
          from
            public.data_pages
          where
            data_pages.id = public.util__storage_object_data_page_id (storage.objects.name) and
            data_pages.visibility = 'public'::public.data_page_visibility and
            data_pages.snapshot_revision = public.util__storage_object_snapshot_revision (storage.objects.name)
        ) and
        public.util__auth_user_may_select_data_page (
          public.util__storage_object_data_page_id (storage.objects.name)
        )
      )
    )
  );

drop policy if exists "Authenticated users can UPLOAD published datasets" on storage.objects;

create policy "Authenticated users can UPLOAD published datasets" on storage.objects for insert to authenticated
with
  check (
    bucket_id = 'published' and
    private.util__auth_user_can_write_data_page_snapshot_object (
      storage.objects.bucket_id,
      storage.objects.name
    )
  );

drop policy if exists "Authenticated users can UPDATE published datasets" on storage.objects;

create policy "Authenticated users can UPDATE published datasets" on storage.objects
for update
  to authenticated using (
    bucket_id = 'published' and
    private.util__auth_user_can_write_data_page_snapshot_object (
      storage.objects.bucket_id,
      storage.objects.name
    )
  )
with
  check (
    bucket_id = 'published' and
    private.util__auth_user_can_write_data_page_snapshot_object (
      storage.objects.bucket_id,
      storage.objects.name
    )
  );

drop policy if exists "Authenticated users can DELETE published datasets" on storage.objects;

create policy "Authenticated users can DELETE published datasets" on storage.objects for delete to authenticated using (
  bucket_id = 'published' and
  private.util__auth_user_can_delete_data_page_snapshot_object (
    storage.objects.bucket_id,
    storage.objects.name
  )
);

drop policy if exists "Users can SELECT private published datasets" on storage.objects;

create policy "Users can SELECT private published datasets" on storage.objects for
select
  to authenticated using (
    bucket_id = 'published-private' and
    (
      exists (
        select
          1
        from
          public.data_pages
        where
          data_pages.id = public.util__storage_object_data_page_id (storage.objects.name) and
          data_pages.snapshot_transition_kind in ('publish', 'abort_publish') and
          data_pages.snapshot_transition_revision = public.util__storage_object_snapshot_revision (storage.objects.name) and
          data_pages.snapshot_transition_target_visibility = 'workspace' and
          public.util__auth_user_can_update_resource (
            'data_page'::public.resource_type,
            data_pages.id
          ) and
          public.util__auth_user_may_select_data_page (data_pages.id)
      ) or
      (
        exists (
          select
            1
          from
            public.data_pages
          where
            data_pages.id = public.util__storage_object_data_page_id (storage.objects.name) and
            data_pages.visibility = 'workspace'::public.data_page_visibility and
            data_pages.snapshot_revision = public.util__storage_object_snapshot_revision (storage.objects.name)
        ) and
        public.util__auth_user_may_select_data_page (
          public.util__storage_object_data_page_id (storage.objects.name)
        )
      )
    )
  );

drop policy if exists "Users can UPLOAD private published datasets" on storage.objects;

create policy "Users can UPLOAD private published datasets" on storage.objects for insert to authenticated
with
  check (
    bucket_id = 'published-private' and
    private.util__auth_user_can_write_data_page_snapshot_object (
      storage.objects.bucket_id,
      storage.objects.name
    )
  );

drop policy if exists "Users can UPDATE private published datasets" on storage.objects;

create policy "Users can UPDATE private published datasets" on storage.objects
for update
  to authenticated using (
    bucket_id = 'published-private' and
    private.util__auth_user_can_write_data_page_snapshot_object (
      storage.objects.bucket_id,
      storage.objects.name
    )
  )
with
  check (
    bucket_id = 'published-private' and
    private.util__auth_user_can_write_data_page_snapshot_object (
      storage.objects.bucket_id,
      storage.objects.name
    )
  );

drop policy if exists "Users can DELETE private published datasets" on storage.objects;

create policy "Users can DELETE private published datasets" on storage.objects for delete to authenticated using (
  bucket_id = 'published-private' and
  private.util__auth_user_can_delete_data_page_snapshot_object (
    storage.objects.bucket_id,
    storage.objects.name
  )
);
