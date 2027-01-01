/**
 * Declarative mirror of every policy on `storage.objects`.
 *
 * This file creates nothing that the `_STORAGE`-prefixed migrations do not
 * already create. It exists so `supabase db diff` knows these policies are
 * intentional. Without it, diff compares the live database, which has the
 * policies, against `supabase/schemas/`, which would not, and writes a
 * migration that DROPS them. Four migrations did exactly that before this
 * mirror existed, none of them recreating what they dropped, which left every
 * database built from migrations alone with no `storage.objects` policies at
 * all. `20260813214231_STORAGE-restore-dropped-object-policies.sql` repaired
 * that timeline.
 *
 * Do not assume a local database would surface the same damage. Measured on
 * CLI v2.98.2, `db reset` does NOT wipe the storage schema, so the
 * `[db.seed] sql_paths` replay is not what restores these policies.
 *
 * Buckets themselves are deliberately absent here: `insert into
 * storage.buckets` is DML, which diff does not track. The `_STORAGE`
 * migrations assert buckets instead.
 *
 * Numbered 99 rather than 100 so it sorts LAST. Schema files are applied in
 * lexicographic order, in which "100." sorts between "10." and "15.". That
 * would place these policies ahead of `16.utils.resource-permissions.sql`,
 * which defines the helpers they call, and the build would fail.
 *
 * Requires `16.utils.resource-permissions` and `18.data_pages__drafts`.
 *
 * Keep in sync with the `_STORAGE` migrations. `supabase db diff` must return
 * empty; any output means this mirror has drifted.
 */
--
-- Bucket `workspaces` (private). Gated on dataset-level access, not mere
-- workspace membership: viewer to read, editor to write. See
-- 20260813151500_STORAGE-gate-workspaces-bucket-on-dataset-access.sql for why
-- the dataset id has to be parsed out of the object name.
--
create policy "Users can SELECT workspace datasets" on storage.objects for
select
  to authenticated using (
    bucket_id = 'workspaces' and
    (storage.foldername (name)) [1] = any (
      array(
        select
          unnest(
            public.util__get_auth_user_workspaces ()
          )::text
      )
    ) and
    (storage.foldername (name)) [2] = 'datasets' and
    public.util__storage_object_dataset_id (name) is not null and
    public.util__storage_object_workspace_id (name) is not null and
    public.util__auth_user_can_access_resource_in_workspace (
      'dataset'::public.resource_type,
      public.util__storage_object_dataset_id (name),
      public.util__storage_object_workspace_id (name),
      'viewer'::public.role_level
    )
  );

create policy "Users can UPLOAD workspace datasets" on storage.objects for insert to authenticated
with
  check (
    bucket_id = 'workspaces' and
    (storage.foldername (name)) [1] = any (
      array(
        select
          unnest(
            public.util__get_auth_user_workspaces ()
          )::text
      )
    ) and
    (storage.foldername (name)) [2] = 'datasets' and
    public.util__storage_object_dataset_id (name) is not null and
    public.util__storage_object_workspace_id (name) is not null and
    public.util__auth_user_can_access_resource_in_workspace (
      'dataset'::public.resource_type,
      public.util__storage_object_dataset_id (name),
      public.util__storage_object_workspace_id (name),
      'editor'::public.role_level
    )
  );

create policy "Users can UPDATE workspace datasets" on storage.objects
for update
  to authenticated using (
    bucket_id = 'workspaces' and
    (storage.foldername (name)) [1] = any (
      array(
        select
          unnest(
            public.util__get_auth_user_workspaces ()
          )::text
      )
    ) and
    (storage.foldername (name)) [2] = 'datasets' and
    public.util__storage_object_dataset_id (name) is not null and
    public.util__storage_object_workspace_id (name) is not null and
    public.util__auth_user_can_access_resource_in_workspace (
      'dataset'::public.resource_type,
      public.util__storage_object_dataset_id (name),
      public.util__storage_object_workspace_id (name),
      'editor'::public.role_level
    )
  )
with
  check (
    bucket_id = 'workspaces' and
    (storage.foldername (name)) [1] = any (
      array(
        select
          unnest(
            public.util__get_auth_user_workspaces ()
          )::text
      )
    ) and
    (storage.foldername (name)) [2] = 'datasets' and
    public.util__storage_object_dataset_id (name) is not null and
    public.util__storage_object_workspace_id (name) is not null and
    public.util__auth_user_can_access_resource_in_workspace (
      'dataset'::public.resource_type,
      public.util__storage_object_dataset_id (name),
      public.util__storage_object_workspace_id (name),
      'editor'::public.role_level
    )
  );

create policy "Users can DELETE workspace datasets" on storage.objects for delete to authenticated using (
  bucket_id = 'workspaces' and
  (storage.foldername (name)) [1] = any (
    array(
      select
        unnest(
          public.util__get_auth_user_workspaces ()
        )::text
    )
  ) and
  (storage.foldername (name)) [2] = 'datasets' and
  public.util__storage_object_dataset_id (name) is not null and
  public.util__storage_object_workspace_id (name) is not null and
  public.util__auth_user_can_access_resource_in_workspace (
    'dataset'::public.resource_type,
    public.util__storage_object_dataset_id (name),
    public.util__storage_object_workspace_id (name),
    'editor'::public.role_level
  )
);

--
-- Bucket `published` (private, world-readable only through RLS after the
-- associated data page row has committed public visibility and the matching
-- revision). Editors can read only the exact active staged object generation so
-- Storage upsert remains retryable without exposing committed snapshots they
-- cannot select. Keeping the bucket private prevents every other download from
-- bypassing these SELECT gates.
--
-- Write access requires edit rights on the data page parsed from the object
-- path, preventing cross-data-page snapshot changes.
--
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

create policy "Authenticated users can UPLOAD published datasets" on storage.objects for insert to authenticated
with
  check (
    bucket_id = 'published' and
    private.util__auth_user_can_write_data_page_snapshot_object (
      storage.objects.bucket_id,
      storage.objects.name
    )
  );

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

create policy "Authenticated users can DELETE published datasets" on storage.objects for delete to authenticated using (
  bucket_id = 'published' and
  private.util__auth_user_can_delete_data_page_snapshot_object (
    storage.objects.bucket_id,
    storage.objects.name
  )
);

--
-- Bucket `published-private` (workspace-only snapshots). Same object paths as
-- `published`; only the bucket varies with visibility. Editors may read staged
-- objects for the exact active publish claim. Viewer-level access starts only
-- after the data page commits workspace visibility.
--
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

create policy "Users can UPLOAD private published datasets" on storage.objects for insert to authenticated
with
  check (
    bucket_id = 'published-private' and
    private.util__auth_user_can_write_data_page_snapshot_object (
      storage.objects.bucket_id,
      storage.objects.name
    )
  );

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

create policy "Users can DELETE private published datasets" on storage.objects for delete to authenticated using (
  bucket_id = 'published-private' and
  private.util__auth_user_can_delete_data_page_snapshot_object (
    storage.objects.bucket_id,
    storage.objects.name
  )
);

--
-- Bucket `opendata` (public catalogue data). The whole bucket is public read.
-- Only the service role writes to it, and it bypasses these policies, so no
-- role is granted a write.
--
create policy "Anyone can select open data datasets" on storage.objects for
select
  to authenticated,
  anon using (bucket_id = 'opendata');

--
-- The private `data-page-pictures` bucket uses the draft policies' three
-- checks. The draft grant keeps pictures on public pages private to their
-- draft editors. Objects are immutable so the previous picture is still
-- available for undo after a replacement.
--
create policy "People who can edit a page can read its pictures" on storage.objects for
select
  to authenticated using (
    bucket_id = 'data-page-pictures' and
    public.util__auth_user_can_update_resource (
      'data_page'::public.resource_type,
      public.util__data_page_picture_page_id (name)
    ) and
    public.util__auth_user_may_select_data_page (
      public.util__data_page_picture_page_id (name)
    ) and
    public.data_pages__auth_user_has_draft_grant (
      public.util__data_page_picture_page_id (name)
    )
  );

create policy "People who can edit a page can add its pictures" on storage.objects for insert to authenticated
with
  check (
    bucket_id = 'data-page-pictures' and
    public.util__auth_user_can_update_resource (
      'data_page'::public.resource_type,
      public.util__data_page_picture_page_id (name)
    ) and
    public.util__auth_user_may_select_data_page (
      public.util__data_page_picture_page_id (name)
    ) and
    public.data_pages__auth_user_has_draft_grant (
      public.util__data_page_picture_page_id (name)
    )
  );

create policy "People who can edit a page can delete its pictures" on storage.objects for delete to authenticated using (
  bucket_id = 'data-page-pictures' and
  public.util__auth_user_can_update_resource (
    'data_page'::public.resource_type,
    public.util__data_page_picture_page_id (name)
  ) and
  public.util__auth_user_may_select_data_page (
    public.util__data_page_picture_page_id (name)
  ) and
  public.data_pages__auth_user_has_draft_grant (
    public.util__data_page_picture_page_id (name)
  )
);
