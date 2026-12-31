-- Until the last clean-up, storage still holds copies in the folder pages were
-- published to before, `dashboards/`. The access rules find a file's page
-- through these functions, so null here means that nobody can open the copy.
begin;

select
  plan (27);

create temp table old_file as
select
  'dashboards/d2004001-0000-4000-8000-000000000001/revisions/11111111-1111-4111-8111-111111111111/datasets/d2007001-0000-4000-8000-000000000001.parquet' as name;

select
  is(
    (select public.util__storage_object_data_page_id (name) from old_file),
    null::uuid,
    'a file in the old folder belongs to no data page'
  );

select
  is(
    (select public.util__storage_object_snapshot_revision (name) from old_file),
    null::uuid,
    'a file in the old folder is no revision'
  );

select
  is(
    (
      select
        public.util__storage_object_data_page_id (
          regexp_replace(name, '^dashboards/', 'data-pages/')
        )
      from
        old_file
    ),
    'd2004001-0000-4000-8000-000000000001'::uuid,
    'the same path in the current folder does belong to one'
  );

-- The rules on storage.objects -----------------------------------------------
--
-- The assertions above cover the path functions only. A rule that allowed the
-- old folder by its prefix would not call them, so each kind of person tries
-- every operation on the same files in both folders. The current folder is the
-- control: it shows that the setup does open what should be open.
--
-- e4000001 owns the workspace and the pages, e4000002 has an editor share,
-- e4000003 a viewer share, e4000004 is a member with no share, and e4000005
-- owns another workspace.
insert into auth.users (id, email, aud, role)
select
  id::uuid,
  id || '@test.dev',
  'authenticated',
  'authenticated'
from
  unnest(
    array[
      'e4000001-0000-4000-8000-000000000001',
      'e4000002-0000-4000-8000-000000000002',
      'e4000003-0000-4000-8000-000000000003',
      'e4000004-0000-4000-8000-000000000004',
      'e4000005-0000-4000-8000-000000000005'
    ]
  ) as id;

insert into public.workspaces (id, owner_id, name, slug)
values
  ('e4001001-0000-4000-8000-000000000001', 'e4000001-0000-4000-8000-000000000001', 'e4 workspace', 'e4-old-folder-ws'),
  ('e4001002-0000-4000-8000-000000000002', 'e4000005-0000-4000-8000-000000000005', 'e4 other workspace', 'e4-old-folder-other-ws');

insert into public.role_groups (id, workspace_id, name, is_builtin)
values
  ('e400cf01-0000-4000-8000-000000000001', 'e4001001-0000-4000-8000-000000000001', 'e4 editor', false),
  ('e400cf02-0000-4000-8000-000000000002', 'e4001002-0000-4000-8000-000000000002', 'e4 other editor', false);

insert into public.role_group_app_roles (role_group_id, app, role)
values
  ('e400cf01-0000-4000-8000-000000000001', 'data_pages', 'editor'),
  ('e400cf02-0000-4000-8000-000000000002', 'data_pages', 'editor');

insert into public.workspace_memberships (id, workspace_id, user_id, role_group_id)
values
  ('e4002001-0000-4000-8000-000000000001', 'e4001001-0000-4000-8000-000000000001', 'e4000001-0000-4000-8000-000000000001', 'e400cf01-0000-4000-8000-000000000001'),
  ('e4002002-0000-4000-8000-000000000002', 'e4001001-0000-4000-8000-000000000001', 'e4000002-0000-4000-8000-000000000002', 'e400cf01-0000-4000-8000-000000000001'),
  ('e4002003-0000-4000-8000-000000000003', 'e4001001-0000-4000-8000-000000000001', 'e4000003-0000-4000-8000-000000000003', 'e400cf01-0000-4000-8000-000000000001'),
  ('e4002004-0000-4000-8000-000000000004', 'e4001001-0000-4000-8000-000000000001', 'e4000004-0000-4000-8000-000000000004', 'e400cf01-0000-4000-8000-000000000001'),
  ('e4002005-0000-4000-8000-000000000005', 'e4001002-0000-4000-8000-000000000002', 'e4000005-0000-4000-8000-000000000005', 'e400cf02-0000-4000-8000-000000000002');

insert into public.user_profiles (id, user_id, workspace_id, membership_id, full_name, display_name)
values
  ('e4003001-0000-4000-8000-000000000001', 'e4000001-0000-4000-8000-000000000001', 'e4001001-0000-4000-8000-000000000001', 'e4002001-0000-4000-8000-000000000001', 'E4 Owner', 'E4 Owner');

-- Two public pages and two workspace pages. One of each is at a numbered
-- revision, and one of each still at the all-zero revision of the legacy path.
insert into public.data_pages (
  id, workspace_id, owner_id, owner_profile_id, name, config, visibility,
  is_restricted, snapshot_revision
)
select
  page.id::uuid,
  'e4001001-0000-4000-8000-000000000001'::uuid,
  'e4000001-0000-4000-8000-000000000001'::uuid,
  'e4003001-0000-4000-8000-000000000001'::uuid,
  page.name,
  '{}'::jsonb,
  page.visibility::public.data_page_visibility,
  true,
  page.revision::uuid
from
  (
    values
      ('e4004001-0000-4000-8000-000000000001', 'e4 public page', 'public', '11111111-1111-4111-8111-111111111111'),
      ('e4004002-0000-4000-8000-000000000002', 'e4 workspace page', 'workspace', '11111111-1111-4111-8111-111111111111'),
      ('e4004003-0000-4000-8000-000000000003', 'e4 legacy public page', 'public', '00000000-0000-0000-0000-000000000000'),
      ('e4004004-0000-4000-8000-000000000004', 'e4 legacy workspace page', 'workspace', '00000000-0000-0000-0000-000000000000')
  ) as page (id, name, visibility, revision);

insert into public.resource_shares (
  resource_type, resource_id, workspace_id, principal_type, principal_id, role
)
select
  'data_page'::public.resource_type,
  data_pages.id,
  data_pages.workspace_id,
  'user'::public.share_principal_type,
  person.id::uuid,
  person.role::public.role_level
from
  public.data_pages
  cross join (
    values
      ('e4000002-0000-4000-8000-000000000002', 'editor'),
      ('e4000003-0000-4000-8000-000000000003', 'viewer')
  ) as person (id, role)
where
  data_pages.workspace_id = 'e4001001-0000-4000-8000-000000000001';

-- A publish is open on every page, to the audience the page already has.
update public.data_pages
set
  snapshot_transition_kind = 'publish',
  snapshot_transition_revision = '22222222-2222-4222-8222-222222222222',
  snapshot_transition_prior_revision = snapshot_revision,
  snapshot_transition_prior_visibility = visibility,
  snapshot_transition_target_visibility = visibility
where
  workspace_id = 'e4001001-0000-4000-8000-000000000001';

-- The files that exist, at the committed revision 1111 and the staged revision
-- 2222, and the files that each person then tries to upload.
create temp table seeded_file (bucket text, path text);

create temp table new_file (bucket text, path text);

insert into seeded_file (bucket, path)
select
  target.bucket,
  file.path
from
  (
    values
      ('published', 'e4004001-0000-4000-8000-000000000001', 'e4004003-0000-4000-8000-000000000003'),
      ('published-private', 'e4004002-0000-4000-8000-000000000002', 'e4004004-0000-4000-8000-000000000004')
  ) as target (bucket, page_id, legacy_page_id)
  cross join lateral (
    values
      (target.page_id || '/revisions/11111111-1111-4111-8111-111111111111/datasets/e4007001-0000-4000-8000-000000000001.parquet'),
      (target.page_id || '/revisions/22222222-2222-4222-8222-222222222222/datasets/e4007002-0000-4000-8000-000000000002.parquet'),
      (target.page_id || '/revisions/11111111-1111-4111-8111-111111111111/maps/e4007003-0000-4000-8000-000000000003.json'),
      (target.page_id || '/revisions/22222222-2222-4222-8222-222222222222/maps/e4007004-0000-4000-8000-000000000004.json'),
      (target.legacy_page_id || '/datasets/e4007005-0000-4000-8000-000000000005.parquet')
  ) as file (path);

insert into new_file (bucket, path)
select
  bucket,
  regexp_replace(path, 'e4007', 'e4008')
from
  seeded_file
where
  path not like '%/revisions/11111111-%';

grant
select
  on seeded_file,
  new_file to anon,
  authenticated;

insert into storage.objects (bucket_id, name)
select
  seeded_file.bucket,
  folder.name || seeded_file.path
from
  seeded_file
  cross join (
    values
      ('dashboards/'),
      ('data-pages/')
  ) as folder (name);

/** Counts the seeded files of one folder, past row level security. */
create function pg_temp.file_count (p_folder text, p_metadata jsonb default null) returns bigint language sql security definer as $$
  select count(*)
  from storage.objects
  where
    name like p_folder || 'e400%' and
    (p_metadata is null or metadata = p_metadata);
$$;

/**
 * Returns what the current role can do with the files of one folder. The update
 * and the delete have no `where`, so Postgres applies only their own rules: a
 * `where` would also apply the read rules, which hide a write rule that allows
 * too much. Every write is rolled back.
 */
create function pg_temp.reach (p_folder text) returns text language plpgsql as $$
declare
  read_count bigint;
  updated_count bigint;
  deleted_count bigint;
  inserted_count bigint := 0;
  file record;
begin
  select count(*) into read_count
  from storage.objects
  where name like p_folder || 'e400%';

  begin
    update storage.objects set metadata = '{"probe": true}'::jsonb;
    updated_count := pg_temp.file_count(p_folder, '{"probe": true}'::jsonb);
    raise sqlstate 'P0999';
  exception
    when sqlstate 'P0999' then null;
  end;

  begin
    deleted_count := pg_temp.file_count(p_folder);
    delete from storage.objects;
    deleted_count := deleted_count - pg_temp.file_count(p_folder);
    raise sqlstate 'P0999';
  exception
    when sqlstate 'P0999' then null;
  end;

  for file in select * from new_file loop
    begin
      insert into storage.objects (bucket_id, name)
      values (file.bucket, p_folder || file.path);
      inserted_count := inserted_count + 1;
      raise sqlstate 'P0999';
    exception
      when sqlstate 'P0999' then null;
      -- Only a refusal by the rules counts. Any other error fails the test.
      when insufficient_privilege then
        if sqlerrm not like 'new row violates row-level security policy%' then
          raise;
        end if;
    end;
  end loop;

  return format(
    'read %s, update %s, delete %s, insert %s',
    read_count, updated_count, deleted_count, inserted_count
  );
end;
$$;

-- The Storage API sets this transaction-local flag before deleting objects.
select
  set_config('storage.allow_delete_query', 'true', true);

-- While a publish is open ----------------------------------------------------
set local role anon;

set local "request.jwt.claims" to '{"role":"anon"}';

select is(pg_temp.reach('dashboards/'), 'read 0, update 0, delete 0, insert 0', 'publishing: a visitor can do nothing in the old folder');

select is(pg_temp.reach('data-pages/'), 'read 3, update 0, delete 0, insert 0', 'publishing: a visitor only reads public files');

set local role authenticated;

set local "request.jwt.claims" to '{"sub":"e4000001-0000-4000-8000-000000000001"}';

select is(pg_temp.reach('dashboards/'), 'read 0, update 0, delete 0, insert 0', 'publishing: the owner and admin can do nothing in the old folder');

select is(pg_temp.reach('data-pages/'), 'read 10, update 4, delete 0, insert 4', 'publishing: the owner and admin reads and writes both buckets');

set local "request.jwt.claims" to '{"sub":"e4000002-0000-4000-8000-000000000002"}';

select is(pg_temp.reach('dashboards/'), 'read 0, update 0, delete 0, insert 0', 'publishing: an editor can do nothing in the old folder');

select is(pg_temp.reach('data-pages/'), 'read 10, update 2, delete 0, insert 2', 'publishing: an editor writes the workspace bucket only');

set local "request.jwt.claims" to '{"sub":"e4000003-0000-4000-8000-000000000003"}';

select is(pg_temp.reach('dashboards/'), 'read 0, update 0, delete 0, insert 0', 'publishing: a viewer can do nothing in the old folder');

select is(pg_temp.reach('data-pages/'), 'read 6, update 0, delete 0, insert 0', 'publishing: a viewer only reads committed files');

set local "request.jwt.claims" to '{"sub":"e4000004-0000-4000-8000-000000000004"}';

select is(pg_temp.reach('dashboards/'), 'read 0, update 0, delete 0, insert 0', 'publishing: a member without access can do nothing in the old folder');

select is(pg_temp.reach('data-pages/'), 'read 3, update 0, delete 0, insert 0', 'publishing: a member without access only reads public files');

set local "request.jwt.claims" to '{"sub":"e4000005-0000-4000-8000-000000000005"}';

select is(pg_temp.reach('dashboards/'), 'read 0, update 0, delete 0, insert 0', 'publishing: another workspace can do nothing in the old folder');

select is(pg_temp.reach('data-pages/'), 'read 3, update 0, delete 0, insert 0', 'publishing: another workspace only reads public files');

-- While files are being cleaned up -------------------------------------------
--
-- The public pages are being unpublished and the workspace pages deleted.
reset role;

update public.data_pages
set
  snapshot_transition_kind = 'abort_publish'
where
  workspace_id = 'e4001001-0000-4000-8000-000000000001';

update public.data_pages
set
  snapshot_transition_kind = null,
  snapshot_transition_revision = null,
  snapshot_transition_prior_revision = null,
  snapshot_transition_prior_visibility = null,
  snapshot_transition_target_visibility = null
where
  workspace_id = 'e4001001-0000-4000-8000-000000000001';

update public.data_pages
set
  snapshot_transition_kind = case
    when visibility = 'public' then 'unpublish'
    else 'delete'
  end::public.data_page_snapshot_transition_kind,
  snapshot_transition_revision = '33333333-3333-4333-8333-333333333333',
  snapshot_transition_prior_revision = snapshot_revision,
  snapshot_transition_prior_visibility = visibility,
  visibility = 'draft'
where
  workspace_id = 'e4001001-0000-4000-8000-000000000001';

set local role anon;

set local "request.jwt.claims" to '{"role":"anon"}';

select is(pg_temp.reach('dashboards/'), 'read 0, update 0, delete 0, insert 0', 'clean-up: a visitor can do nothing in the old folder');

select is(pg_temp.reach('data-pages/'), 'read 0, update 0, delete 0, insert 0', 'clean-up: a visitor can do nothing in the current folder');

set local role authenticated;

set local "request.jwt.claims" to '{"sub":"e4000001-0000-4000-8000-000000000001"}';

select is(pg_temp.reach('dashboards/'), 'read 0, update 0, delete 0, insert 0', 'clean-up: the owner and admin can do nothing in the old folder');

select is(pg_temp.reach('data-pages/'), 'read 0, update 0, delete 10, insert 0', 'clean-up: the owner and admin deletes every file');

set local "request.jwt.claims" to '{"sub":"e4000002-0000-4000-8000-000000000002"}';

select is(pg_temp.reach('dashboards/'), 'read 0, update 0, delete 0, insert 0', 'clean-up: an editor can do nothing in the old folder');

select is(pg_temp.reach('data-pages/'), 'read 0, update 0, delete 5, insert 0', 'clean-up: an editor deletes unpublished files, not those of a delete');

set local "request.jwt.claims" to '{"sub":"e4000003-0000-4000-8000-000000000003"}';

select is(pg_temp.reach('dashboards/'), 'read 0, update 0, delete 0, insert 0', 'clean-up: a viewer can do nothing in the old folder');

select is(pg_temp.reach('data-pages/'), 'read 0, update 0, delete 0, insert 0', 'clean-up: a viewer can do nothing in the current folder');

set local "request.jwt.claims" to '{"sub":"e4000004-0000-4000-8000-000000000004"}';

select is(pg_temp.reach('dashboards/'), 'read 0, update 0, delete 0, insert 0', 'clean-up: a member without access can do nothing in the old folder');

select is(pg_temp.reach('data-pages/'), 'read 0, update 0, delete 0, insert 0', 'clean-up: a member without access can do nothing in the current folder');

set local "request.jwt.claims" to '{"sub":"e4000005-0000-4000-8000-000000000005"}';

select is(pg_temp.reach('dashboards/'), 'read 0, update 0, delete 0, insert 0', 'clean-up: another workspace can do nothing in the old folder');

select is(pg_temp.reach('data-pages/'), 'read 0, update 0, delete 0, insert 0', 'clean-up: another workspace can do nothing in the current folder');

reset role;

select
  *
from
  finish ();

rollback;
