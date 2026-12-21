\set ON_ERROR_STOP on

/**
 * `rpc_datasets__save_geocoding_binding` saves how a dataset's addresses
 * are read. Only an editor who can see the dataset may call it, never on a
 * virtual dataset, and every address column must be a stored column of the
 * dataset. The first save adds the three location columns under free names,
 * checking data source edit rights on Postgres table datasets. A later save
 * that changes the address columns or the country deletes the found
 * locations, whose keys no longer mean the same addresses. Refusals raise a
 * stable SQLSTATE and `hint` and change nothing.
 */
begin;

set search_path to extensions, public;

/**
 * Runs a statement as the given signed-in user. Returns `SQLSTATE:hint`
 * when an error carries a hint, `SQLSTATE` when it has none, or 'no error'.
 */
create function pg_temp.error_as (p_user_id uuid, p_sql text) returns text language plpgsql as $$
declare
  v_hint text;
  v_state text;
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p_user_id, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  begin
    execute p_sql;
  exception
    when others then
      get stacked diagnostics v_hint = pg_exception_hint, v_state = returned_sqlstate;
      execute 'reset role';
      if nullif(v_hint, '') is not null then
        return v_state || ':' || v_hint;
      end if;
      return v_state;
  end;
  execute 'reset role';
  return 'no error';
end;
$$;

/**
 * Saves location settings as the given user and returns `SQLSTATE:hint`,
 * `SQLSTATE`, or 'no error'.
 */
create function pg_temp.save_as (
  p_user_id uuid,
  p_dataset_id uuid,
  p_column_ids uuid[],
  p_country_code text,
  p_language text
) returns text language sql as $$
  select pg_temp.error_as (
    p_user_id,
    format(
      'select public.rpc_datasets__save_geocoding_binding (%L::uuid, %L::uuid[], %L, %L)',
      p_dataset_id,
      p_column_ids,
      p_country_code,
      p_language
    )
  );
$$;

insert into auth.users (id, email, aud, role)
values
  ('c1000000-0000-4000-8000-000000000000'::uuid, 'save_ws_owner@test.dev', 'authenticated', 'authenticated'),
  ('c1000001-0000-4000-8000-000000000001'::uuid, 'save_owner@test.dev', 'authenticated', 'authenticated'),
  ('c1000002-0000-4000-8000-000000000002'::uuid, 'save_viewer@test.dev', 'authenticated', 'authenticated'),
  ('c1000003-0000-4000-8000-000000000003'::uuid, 'save_outsider@test.dev', 'authenticated', 'authenticated'),
  ('c1000004-0000-4000-8000-000000000004'::uuid, 'save_unshared_editor@test.dev', 'authenticated', 'authenticated'),
  ('c1000005-0000-4000-8000-000000000005'::uuid, 'save_shared_editor@test.dev', 'authenticated', 'authenticated'),
  ('c1000006-0000-4000-8000-000000000006'::uuid, 'save_pg_shared_editor@test.dev', 'authenticated', 'authenticated'),
  ('c1000007-0000-4000-8000-000000000007'::uuid, 'save_zero_member@test.dev', 'authenticated', 'authenticated'),
  ('c1000008-0000-4000-8000-000000000008'::uuid, 'save_removed_member@test.dev', 'authenticated', 'authenticated')
on conflict (id) do nothing;

-- One member owns the workspace, another owns the datasets, and an
-- outsider owns a separate workspace.
insert into public.workspaces (id, owner_id, name, slug)
values
  ('c1100001-0000-4000-8000-000000000001'::uuid, 'c1000000-0000-4000-8000-000000000000'::uuid, 'save ws', 'save-ws'),
  ('c1100002-0000-4000-8000-000000000002'::uuid, 'c1000003-0000-4000-8000-000000000003'::uuid, 'save other ws', 'save-other-ws')
on conflict (id) do nothing;

insert into public.workspace_memberships (id, workspace_id, user_id)
values
  ('c1200000-0000-4000-8000-000000000000'::uuid, 'c1100001-0000-4000-8000-000000000001'::uuid, 'c1000000-0000-4000-8000-000000000000'::uuid),
  ('c1200001-0000-4000-8000-000000000001'::uuid, 'c1100001-0000-4000-8000-000000000001'::uuid, 'c1000001-0000-4000-8000-000000000001'::uuid),
  ('c1200002-0000-4000-8000-000000000002'::uuid, 'c1100001-0000-4000-8000-000000000001'::uuid, 'c1000002-0000-4000-8000-000000000002'::uuid),
  ('c1200003-0000-4000-8000-000000000003'::uuid, 'c1100002-0000-4000-8000-000000000002'::uuid, 'c1000003-0000-4000-8000-000000000003'::uuid),
  ('c1200004-0000-4000-8000-000000000004'::uuid, 'c1100001-0000-4000-8000-000000000001'::uuid, 'c1000004-0000-4000-8000-000000000004'::uuid),
  ('c1200005-0000-4000-8000-000000000005'::uuid, 'c1100001-0000-4000-8000-000000000001'::uuid, 'c1000005-0000-4000-8000-000000000005'::uuid),
  ('c1200006-0000-4000-8000-000000000006'::uuid, 'c1100001-0000-4000-8000-000000000001'::uuid, 'c1000006-0000-4000-8000-000000000006'::uuid),
  ('c1200008-0000-4000-8000-000000000008'::uuid, 'c1100001-0000-4000-8000-000000000001'::uuid, 'c1000008-0000-4000-8000-000000000008'::uuid)
on conflict (id) do nothing;

insert into public.user_profiles (id, user_id, workspace_id, membership_id, full_name, display_name)
values
  ('c1300000-0000-4000-8000-000000000000'::uuid, 'c1000000-0000-4000-8000-000000000000'::uuid, 'c1100001-0000-4000-8000-000000000001'::uuid, 'c1200000-0000-4000-8000-000000000000'::uuid, 'Workspace Owner', 'Workspace Owner'),
  ('c1300001-0000-4000-8000-000000000001'::uuid, 'c1000001-0000-4000-8000-000000000001'::uuid, 'c1100001-0000-4000-8000-000000000001'::uuid, 'c1200001-0000-4000-8000-000000000001'::uuid, 'Dataset Owner', 'Dataset Owner'),
  ('c1300002-0000-4000-8000-000000000002'::uuid, 'c1000002-0000-4000-8000-000000000002'::uuid, 'c1100001-0000-4000-8000-000000000001'::uuid, 'c1200002-0000-4000-8000-000000000002'::uuid, 'Viewer', 'Viewer'),
  ('c1300003-0000-4000-8000-000000000003'::uuid, 'c1000003-0000-4000-8000-000000000003'::uuid, 'c1100002-0000-4000-8000-000000000002'::uuid, 'c1200003-0000-4000-8000-000000000003'::uuid, 'Outsider', 'Outsider'),
  ('c1300004-0000-4000-8000-000000000004'::uuid, 'c1000004-0000-4000-8000-000000000004'::uuid, 'c1100001-0000-4000-8000-000000000001'::uuid, 'c1200004-0000-4000-8000-000000000004'::uuid, 'Unshared Editor', 'Unshared Editor'),
  ('c1300005-0000-4000-8000-000000000005'::uuid, 'c1000005-0000-4000-8000-000000000005'::uuid, 'c1100001-0000-4000-8000-000000000001'::uuid, 'c1200005-0000-4000-8000-000000000005'::uuid, 'Shared Editor', 'Shared Editor'),
  ('c1300006-0000-4000-8000-000000000006'::uuid, 'c1000006-0000-4000-8000-000000000006'::uuid, 'c1100001-0000-4000-8000-000000000001'::uuid, 'c1200006-0000-4000-8000-000000000006'::uuid, 'Postgres Shared Editor', 'Postgres Shared Editor'),
  ('c1300008-0000-4000-8000-000000000008'::uuid, 'c1000008-0000-4000-8000-000000000008'::uuid, 'c1100001-0000-4000-8000-000000000001'::uuid, 'c1200008-0000-4000-8000-000000000008'::uuid, 'Removed Member', 'Removed Member')
on conflict (id) do nothing;

-- Assign built-in role groups. The dataset owner, unshared editor, shared
-- editor, and removed member (c1000008, before membership removal) hold
-- workspace-wide Global Editor (data_sources: editor). The viewer and
-- Postgres shared editor hold Global Viewer (no data_sources: editor).
-- Only the workspace owner holds Global Admin.
update public.workspace_memberships wm
set role_group_id = rg.id
from public.role_groups rg
where
  wm.workspace_id = 'c1100001-0000-4000-8000-000000000001'::uuid and
  rg.workspace_id = wm.workspace_id and
  rg.is_builtin and
  rg.name = case wm.user_id
    when 'c1000000-0000-4000-8000-000000000000'::uuid then 'Global Admin'
    when 'c1000002-0000-4000-8000-000000000002'::uuid then 'Global Viewer'
    when 'c1000006-0000-4000-8000-000000000006'::uuid then 'Global Viewer'
    else 'Global Editor'
  end;

insert into public.datasets (id, workspace_id, owner_id, owner_profile_id, name, source_type, is_restricted)
values
  ('c1400001-0000-4000-8000-000000000001'::uuid, 'c1100001-0000-4000-8000-000000000001'::uuid, 'c1000001-0000-4000-8000-000000000001'::uuid, 'c1300001-0000-4000-8000-000000000001'::uuid, 'London landmarks', 'csv_file'::public.datasets__source_type, false),
  ('c1400002-0000-4000-8000-000000000002'::uuid, 'c1100001-0000-4000-8000-000000000001'::uuid, 'c1000001-0000-4000-8000-000000000001'::uuid, 'c1300001-0000-4000-8000-000000000001'::uuid, 'Renamed landmarks', 'csv_file'::public.datasets__source_type, false),
  ('c1400003-0000-4000-8000-000000000003'::uuid, 'c1100001-0000-4000-8000-000000000001'::uuid, 'c1000001-0000-4000-8000-000000000001'::uuid, 'c1300001-0000-4000-8000-000000000001'::uuid, 'Landmarks view', 'virtual'::public.datasets__source_type, false),
  ('c1400004-0000-4000-8000-000000000004'::uuid, 'c1100001-0000-4000-8000-000000000001'::uuid, 'c1000001-0000-4000-8000-000000000001'::uuid, 'c1300001-0000-4000-8000-000000000001'::uuid, 'Postgres landmarks', 'postgres_table'::public.datasets__source_type, false),
  ('c1400005-0000-4000-8000-000000000005'::uuid, 'c1100001-0000-4000-8000-000000000001'::uuid, 'c1000001-0000-4000-8000-000000000001'::uuid, 'c1300001-0000-4000-8000-000000000001'::uuid, 'Restricted shared landmarks', 'csv_file'::public.datasets__source_type, true),
  ('c1400006-0000-4000-8000-000000000006'::uuid, 'c1100001-0000-4000-8000-000000000001'::uuid, 'c1000001-0000-4000-8000-000000000001'::uuid, 'c1300001-0000-4000-8000-000000000001'::uuid, 'Private landmarks', 'csv_file'::public.datasets__source_type, true),
  ('c1400007-0000-4000-8000-000000000007'::uuid, 'c1100001-0000-4000-8000-000000000001'::uuid, 'c1000001-0000-4000-8000-000000000001'::uuid, 'c1300001-0000-4000-8000-000000000001'::uuid, 'Collision landmarks', 'csv_file'::public.datasets__source_type, false),
  ('c1400008-0000-4000-8000-000000000008'::uuid, 'c1100001-0000-4000-8000-000000000001'::uuid, 'c1000001-0000-4000-8000-000000000001'::uuid, 'c1300001-0000-4000-8000-000000000001'::uuid, 'Membership removal landmarks', 'csv_file'::public.datasets__source_type, false)
on conflict (id) do nothing;

-- Explicit direct editor shares. Unshared editor c1000004 has zero shares.
insert into public.resource_shares (id, workspace_id, resource_type, resource_id, principal_type, principal_id, role)
values
  (
    'c1450001-0000-4000-8000-000000000001'::uuid,
    'c1100001-0000-4000-8000-000000000001'::uuid,
    'dataset'::public.resource_type,
    'c1400001-0000-4000-8000-000000000001'::uuid,
    'user'::public.share_principal_type,
    'c1000005-0000-4000-8000-000000000005'::uuid,
    'editor'::public.role_level
  ),
  (
    'c1450002-0000-4000-8000-000000000002'::uuid,
    'c1100001-0000-4000-8000-000000000001'::uuid,
    'dataset'::public.resource_type,
    'c1400005-0000-4000-8000-000000000005'::uuid,
    'user'::public.share_principal_type,
    'c1000005-0000-4000-8000-000000000005'::uuid,
    'editor'::public.role_level
  ),
  (
    'c1450003-0000-4000-8000-000000000003'::uuid,
    'c1100001-0000-4000-8000-000000000001'::uuid,
    'dataset'::public.resource_type,
    'c1400004-0000-4000-8000-000000000004'::uuid,
    'user'::public.share_principal_type,
    'c1000006-0000-4000-8000-000000000006'::uuid,
    'editor'::public.role_level
  ),
  (
    'c1450004-0000-4000-8000-000000000004'::uuid,
    'c1100001-0000-4000-8000-000000000001'::uuid,
    'dataset'::public.resource_type,
    'c1400008-0000-4000-8000-000000000008'::uuid,
    'user'::public.share_principal_type,
    'c1000008-0000-4000-8000-000000000008'::uuid,
    'editor'::public.role_level
  )
on conflict (id) do nothing;

-- Dataset 2 stores a column called LATITUDE under another display name and
-- a column called Location_Match. Dataset 7 takes latitude,
-- location_latitude, location_longitude, and location_match.
insert into public.dataset_columns (id, dataset_id, workspace_id, original_name, name, original_data_type, detected_data_type, data_type, column_idx)
values
  ('c1500001-0000-4000-8000-000000000001'::uuid, 'c1400001-0000-4000-8000-000000000001'::uuid, 'c1100001-0000-4000-8000-000000000001'::uuid, 'street', 'street', 'VARCHAR', 'VARCHAR', 'varchar', 0),
  ('c1500002-0000-4000-8000-000000000002'::uuid, 'c1400001-0000-4000-8000-000000000001'::uuid, 'c1100001-0000-4000-8000-000000000001'::uuid, 'city', 'city', 'VARCHAR', 'VARCHAR', 'varchar', 1),
  ('c1500003-0000-4000-8000-000000000003'::uuid, 'c1400002-0000-4000-8000-000000000002'::uuid, 'c1100001-0000-4000-8000-000000000001'::uuid, 'street', 'street', 'VARCHAR', 'VARCHAR', 'varchar', 0),
  ('c1500004-0000-4000-8000-000000000004'::uuid, 'c1400002-0000-4000-8000-000000000002'::uuid, 'c1100001-0000-4000-8000-000000000001'::uuid, 'LATITUDE', 'lat_text', 'VARCHAR', 'VARCHAR', 'varchar', 1),
  ('c1500005-0000-4000-8000-000000000005'::uuid, 'c1400002-0000-4000-8000-000000000002'::uuid, 'c1100001-0000-4000-8000-000000000001'::uuid, 'Location_Match', 'Location_Match', 'VARCHAR', 'VARCHAR', 'varchar', 2),
  ('c1500006-0000-4000-8000-000000000006'::uuid, 'c1400003-0000-4000-8000-000000000003'::uuid, 'c1100001-0000-4000-8000-000000000001'::uuid, 'street', 'street', 'VARCHAR', 'VARCHAR', 'varchar', 0),
  ('c1500007-0000-4000-8000-000000000007'::uuid, 'c1400004-0000-4000-8000-000000000004'::uuid, 'c1100001-0000-4000-8000-000000000001'::uuid, 'street', 'street', 'VARCHAR', 'VARCHAR', 'varchar', 0),
  ('c1500008-0000-4000-8000-000000000008'::uuid, 'c1400005-0000-4000-8000-000000000005'::uuid, 'c1100001-0000-4000-8000-000000000001'::uuid, 'street', 'street', 'VARCHAR', 'VARCHAR', 'varchar', 0),
  ('c1500009-0000-4000-8000-000000000009'::uuid, 'c1400005-0000-4000-8000-000000000005'::uuid, 'c1100001-0000-4000-8000-000000000001'::uuid, 'city', 'city', 'VARCHAR', 'VARCHAR', 'varchar', 1),
  ('c1500010-0000-4000-8000-000000000010'::uuid, 'c1400006-0000-4000-8000-000000000006'::uuid, 'c1100001-0000-4000-8000-000000000001'::uuid, 'street', 'street', 'VARCHAR', 'VARCHAR', 'varchar', 0),
  ('c1500011-0000-4000-8000-000000000011'::uuid, 'c1400007-0000-4000-8000-000000000007'::uuid, 'c1100001-0000-4000-8000-000000000001'::uuid, 'street', 'street', 'VARCHAR', 'VARCHAR', 'varchar', 0),
  ('c1500012-0000-4000-8000-000000000012'::uuid, 'c1400007-0000-4000-8000-000000000007'::uuid, 'c1100001-0000-4000-8000-000000000001'::uuid, 'latitude', 'latitude', 'DOUBLE', 'DOUBLE', 'double', 1),
  ('c1500013-0000-4000-8000-000000000013'::uuid, 'c1400007-0000-4000-8000-000000000007'::uuid, 'c1100001-0000-4000-8000-000000000001'::uuid, 'location_latitude', 'location_latitude', 'DOUBLE', 'DOUBLE', 'double', 2),
  ('c1500014-0000-4000-8000-000000000014'::uuid, 'c1400007-0000-4000-8000-000000000007'::uuid, 'c1100001-0000-4000-8000-000000000001'::uuid, 'location_longitude', 'location_longitude', 'DOUBLE', 'DOUBLE', 'double', 3),
  ('c1500015-0000-4000-8000-000000000015'::uuid, 'c1400007-0000-4000-8000-000000000007'::uuid, 'c1100001-0000-4000-8000-000000000001'::uuid, 'location_match', 'location_match', 'VARCHAR', 'VARCHAR', 'varchar', 4),
  ('c1500016-0000-4000-8000-000000000016'::uuid, 'c1400008-0000-4000-8000-000000000008'::uuid, 'c1100001-0000-4000-8000-000000000001'::uuid, 'street', 'street', 'VARCHAR', 'VARCHAR', 'varchar', 0)
on conflict (id) do nothing;

select plan (58);

-- Refusals. None of them changes anything.

-- 1.
select is (
  pg_temp.save_as ('c1000002-0000-4000-8000-000000000002'::uuid, 'c1400001-0000-4000-8000-000000000001'::uuid, array['c1500001-0000-4000-8000-000000000001']::uuid[], 'gb', 'en'),
  '42501:dataset_editor_required',
  'a workspace viewer cannot save location settings'
);

-- 2.
select is (
  pg_temp.save_as ('c1000003-0000-4000-8000-000000000003'::uuid, 'c1400001-0000-4000-8000-000000000001'::uuid, array['c1500001-0000-4000-8000-000000000001']::uuid[], 'gb', 'en'),
  '42501:dataset_editor_required',
  'someone outside the workspace cannot save location settings'
);

-- 3.
select is (
  pg_temp.save_as ('c1000004-0000-4000-8000-000000000004'::uuid, 'c1400001-0000-4000-8000-000000000001'::uuid, array['c1500001-0000-4000-8000-000000000001']::uuid[], 'gb', 'en'),
  '42501:dataset_editor_required',
  'an unshared workspace-wide global editor cannot save on another member''s unrestricted dataset'
);

-- 4.
select is (
  pg_temp.save_as ('c1000000-0000-4000-8000-000000000000'::uuid, 'c1400006-0000-4000-8000-000000000006'::uuid, array['c1500010-0000-4000-8000-000000000010']::uuid[], 'gb', 'en'),
  '42501:dataset_editor_required',
  'a workspace owner and settings admin cannot save on a private-to-owner dataset'
);

-- 5.
select is (
  pg_temp.save_as ('c1000001-0000-4000-8000-000000000001'::uuid, 'c1499999-0000-4000-8000-000000000099'::uuid, array['c1500001-0000-4000-8000-000000000001']::uuid[], 'gb', 'en'),
  '42501:dataset_editor_required',
  'a missing dataset raises the same editor error as a hidden dataset'
);

-- 6.
select is (
  pg_temp.save_as ('c1000001-0000-4000-8000-000000000001'::uuid, null, array['c1500001-0000-4000-8000-000000000001']::uuid[], 'gb', 'en'),
  '42501:dataset_editor_required',
  'a null dataset id raises the same editor error'
);

-- 7.
select is (
  pg_temp.save_as ('c1000007-0000-4000-8000-000000000007'::uuid, 'c1400001-0000-4000-8000-000000000001'::uuid, array['c1500001-0000-4000-8000-000000000001']::uuid[], 'gb', 'en'),
  '42501:dataset_editor_required',
  'a user with zero workspace memberships gets the uniform editor error on an existing dataset'
);

-- 8.
select is (
  pg_temp.save_as ('c1000007-0000-4000-8000-000000000007'::uuid, 'c1499999-0000-4000-8000-000000000099'::uuid, array['c1500001-0000-4000-8000-000000000001']::uuid[], 'gb', 'en'),
  '42501:dataset_editor_required',
  'a user with zero workspace memberships gets the uniform editor error on a missing dataset'
);

-- 9.
select is (
  pg_temp.save_as ('c1000001-0000-4000-8000-000000000001'::uuid, 'c1400003-0000-4000-8000-000000000003'::uuid, array['c1500006-0000-4000-8000-000000000006']::uuid[], 'gb', 'en'),
  '0A000:dataset_source_unsupported',
  'a virtual dataset cannot have location settings'
);

-- 10.
select is (
  pg_temp.save_as ('c1000006-0000-4000-8000-000000000006'::uuid, 'c1400004-0000-4000-8000-000000000004'::uuid, array['c1500007-0000-4000-8000-000000000007']::uuid[], 'gb', 'en'),
  '42501:data_sources_editor_required',
  'a shared editor without data_sources editor rights cannot add location columns to a Postgres dataset'
);

-- 11.
select is (
  pg_temp.save_as ('c1000001-0000-4000-8000-000000000001'::uuid, 'c1400001-0000-4000-8000-000000000001'::uuid, array['c1500001-0000-4000-8000-000000000001']::uuid[], 'GB', 'en'),
  '22023:geocoding_settings_invalid',
  'the country code must be two lowercase letters'
);

-- 12.
select is (
  pg_temp.save_as ('c1000001-0000-4000-8000-000000000001'::uuid, 'c1400001-0000-4000-8000-000000000001'::uuid, array['c1500001-0000-4000-8000-000000000001']::uuid[], null, 'en'),
  '22023:geocoding_settings_invalid',
  'the country code cannot be null'
);

-- 13.
select is (
  pg_temp.save_as ('c1000001-0000-4000-8000-000000000001'::uuid, 'c1400001-0000-4000-8000-000000000001'::uuid, array['c1500001-0000-4000-8000-000000000001']::uuid[], 'gb', 'eng'),
  '22023:geocoding_settings_invalid',
  'the language must be a two-letter code'
);

-- 14.
select is (
  pg_temp.save_as ('c1000001-0000-4000-8000-000000000001'::uuid, 'c1400001-0000-4000-8000-000000000001'::uuid, array['c1500001-0000-4000-8000-000000000001']::uuid[], 'gb', null),
  '22023:geocoding_settings_invalid',
  'the language cannot be null'
);

-- 15.
select is (
  pg_temp.save_as ('c1000001-0000-4000-8000-000000000001'::uuid, 'c1400001-0000-4000-8000-000000000001'::uuid, '{}'::uuid[], 'gb', 'en'),
  '22023:geocoding_settings_invalid',
  'at least one address column is required'
);

-- 16.
select is (
  pg_temp.error_as (
    'c1000001-0000-4000-8000-000000000001'::uuid,
    $$select public.rpc_datasets__save_geocoding_binding ('c1400001-0000-4000-8000-000000000001'::uuid, array[array['c1500001-0000-4000-8000-000000000001'::uuid]], 'gb', 'en')$$
  ),
  '22023:geocoding_settings_invalid',
  'multidimensional address column arrays are rejected cleanly'
);

-- 17.
select is (
  pg_temp.save_as ('c1000001-0000-4000-8000-000000000001'::uuid, 'c1400001-0000-4000-8000-000000000001'::uuid, array[null::uuid], 'gb', 'en'),
  '22023:geocoding_settings_invalid',
  'null address column entries are rejected'
);

-- 18.
select is (
  pg_temp.save_as ('c1000001-0000-4000-8000-000000000001'::uuid, 'c1400001-0000-4000-8000-000000000001'::uuid, array(select gen_random_uuid() from generate_series(1, 7)), 'gb', 'en'),
  '22023:geocoding_settings_invalid',
  'at most six address columns can be used'
);

-- 19.
select is (
  pg_temp.save_as ('c1000001-0000-4000-8000-000000000001'::uuid, 'c1400001-0000-4000-8000-000000000001'::uuid, array['c1500001-0000-4000-8000-000000000001', 'c1500001-0000-4000-8000-000000000001']::uuid[], 'gb', 'en'),
  '22023:geocoding_settings_invalid',
  'an address column cannot be listed twice'
);

-- 20.
select is (
  pg_temp.save_as ('c1000001-0000-4000-8000-000000000001'::uuid, 'c1400001-0000-4000-8000-000000000001'::uuid, array['c1500003-0000-4000-8000-000000000003']::uuid[], 'gb', 'en'),
  '22023:column_not_in_dataset',
  'an address column must belong to the dataset'
);

-- 21.
select is (
  (select count(*)::integer from public.datasets__geocoding_bindings),
  0,
  'the refusals saved no location settings'
);

-- 22.
select is (
  (select count(*)::integer from public.dataset_columns where dataset_id = 'c1400001-0000-4000-8000-000000000001'::uuid),
  2,
  'the refusals added no columns to the unrestricted dataset'
);

-- 23.
select is (
  (select count(*)::integer from public.dataset_columns where dataset_id = 'c1400004-0000-4000-8000-000000000004'::uuid),
  1,
  'the refusal added no columns to the Postgres dataset'
);

-- First saves: dataset owner, explicitly shared editor, and Postgres dataset.

-- 24.
select is (
  pg_temp.save_as ('c1000001-0000-4000-8000-000000000001'::uuid, 'c1400001-0000-4000-8000-000000000001'::uuid, array['c1500001-0000-4000-8000-000000000001', 'c1500002-0000-4000-8000-000000000002']::uuid[], 'gb', 'en'),
  'no error',
  'the dataset owner saves location settings'
);

-- 25.
select is (
  (select consented_by from public.datasets__geocoding_bindings where dataset_id = 'c1400001-0000-4000-8000-000000000001'::uuid),
  'c1000001-0000-4000-8000-000000000001'::uuid,
  'the first save records who agreed to send the addresses'
);

-- 26.
select is (
  (select array_agg(dc.name order by dc.column_idx) from public.dataset_columns dc where dc.dataset_id = 'c1400001-0000-4000-8000-000000000001'::uuid),
  array['street', 'city', 'latitude', 'longitude', 'location_match'],
  'the first save adds latitude, longitude, and location_match after the stored columns'
);

-- 27.
select is (
  (
    select array_agg(dc.original_name order by dc.column_idx)
    from public.dataset_columns dc
    where dc.dataset_id = 'c1400001-0000-4000-8000-000000000001'::uuid and dc.column_idx >= 2
  ),
  array['latitude', 'longitude', 'location_match'],
  'each location column stores its created name as original_name'
);

-- 28.
select is (
  (
    select array_agg(dc.original_data_type || '/' || dc.detected_data_type::text || '/' || dc.data_type::text order by dc.column_idx)
    from public.dataset_columns dc
    where dc.dataset_id = 'c1400001-0000-4000-8000-000000000001'::uuid and dc.column_idx >= 2
  ),
  array['DOUBLE/DOUBLE/double', 'DOUBLE/DOUBLE/double', 'VARCHAR/VARCHAR/varchar'],
  'the coordinates are doubles and the location match is text'
);

-- 29.
select is (
  (
    select array[lat.name, lon.name, m.name]
    from public.datasets__geocoding_bindings b
    join public.dataset_columns lat on lat.id = b.latitude_column_id
    join public.dataset_columns lon on lon.id = b.longitude_column_id
    join public.dataset_columns m on m.id = b.match_column_id
    where b.dataset_id = 'c1400001-0000-4000-8000-000000000001'::uuid
  ),
  array['latitude', 'longitude', 'location_match'],
  'the settings point at the three location columns they added'
);

-- 30.
select is (
  pg_temp.save_as (
    'c1000001-0000-4000-8000-000000000001'::uuid,
    'c1400001-0000-4000-8000-000000000001'::uuid,
    array[(select latitude_column_id from public.datasets__geocoding_bindings where dataset_id = 'c1400001-0000-4000-8000-000000000001'::uuid)],
    'gb',
    'en'
  ),
  '22023:column_not_in_dataset',
  'the latitude location column cannot be an address column'
);

-- 31.
select is (
  pg_temp.save_as (
    'c1000001-0000-4000-8000-000000000001'::uuid,
    'c1400001-0000-4000-8000-000000000001'::uuid,
    array[(select match_column_id from public.datasets__geocoding_bindings where dataset_id = 'c1400001-0000-4000-8000-000000000001'::uuid)],
    'gb',
    'en'
  ),
  '22023:column_not_in_dataset',
  'the location match column cannot be an address column'
);

-- 32.
select is (
  pg_temp.save_as ('c1000005-0000-4000-8000-000000000005'::uuid, 'c1400005-0000-4000-8000-000000000005'::uuid, array['c1500008-0000-4000-8000-000000000008', 'c1500009-0000-4000-8000-000000000009']::uuid[], 'gb', 'en'),
  'no error',
  'an explicitly shared editor saves location settings on a restricted dataset'
);

-- 33.
select is (
  (select consented_by from public.datasets__geocoding_bindings where dataset_id = 'c1400005-0000-4000-8000-000000000005'::uuid),
  'c1000005-0000-4000-8000-000000000005'::uuid,
  'the shared editor''s first save records them as consented_by'
);

-- 34.
select is (
  (select array_agg(dc.name order by dc.column_idx) from public.dataset_columns dc where dc.dataset_id = 'c1400005-0000-4000-8000-000000000005'::uuid),
  array['street', 'city', 'latitude', 'longitude', 'location_match'],
  'the shared editor''s first save adds the three location columns'
);

-- 35.
select is (
  pg_temp.save_as ('c1000001-0000-4000-8000-000000000001'::uuid, 'c1400004-0000-4000-8000-000000000004'::uuid, array['c1500007-0000-4000-8000-000000000007']::uuid[], 'gb', 'en'),
  'no error',
  'a dataset owner with data_sources editor rights saves location settings on a Postgres dataset'
);

-- 36.
select is (
  (select array_agg(dc.name order by dc.column_idx) from public.dataset_columns dc where dc.dataset_id = 'c1400004-0000-4000-8000-000000000004'::uuid),
  array['street', 'latitude', 'longitude', 'location_match'],
  'the Postgres dataset receives its three location columns'
);

-- Saving again.

insert into public.datasets__geocoded_addresses (workspace_id, dataset_id, address_key, address_text, status, latitude, longitude, precision, matched_level, matched_label, confidence, source)
values ('c1100001-0000-4000-8000-000000000001'::uuid, 'c1400001-0000-4000-8000-000000000001'::uuid, '221b baker street, london', '221B Baker Street, London', 'found', 51.5238, -0.1586, 'address', 0, 'Baker Street', 0.92, 'provider');

-- 37.
select is (
  pg_temp.save_as ('c1000005-0000-4000-8000-000000000005'::uuid, 'c1400001-0000-4000-8000-000000000001'::uuid, array['c1500001-0000-4000-8000-000000000001', 'c1500002-0000-4000-8000-000000000002']::uuid[], 'gb', 'fr'),
  'no error',
  'an explicitly shared editor changes only the language'
);

-- 38.
select is (
  (select language from public.datasets__geocoding_bindings where dataset_id = 'c1400001-0000-4000-8000-000000000001'::uuid),
  'fr',
  'saving a new language persists the updated language'
);

-- 39.
select is (
  (select count(*)::integer from public.datasets__geocoded_addresses where dataset_id = 'c1400001-0000-4000-8000-000000000001'::uuid),
  1,
  'changing only the language keeps the found locations'
);

-- 40.
select is (
  (select consented_by from public.datasets__geocoding_bindings where dataset_id = 'c1400001-0000-4000-8000-000000000001'::uuid),
  'c1000001-0000-4000-8000-000000000001'::uuid,
  'a later save by another editor keeps the original consented_by'
);

-- 41.
select is (
  (select count(*)::integer from public.dataset_columns where dataset_id = 'c1400001-0000-4000-8000-000000000001'::uuid),
  5,
  'saving again adds no columns'
);

-- 42.
select is (
  pg_temp.save_as ('c1000001-0000-4000-8000-000000000001'::uuid, 'c1400001-0000-4000-8000-000000000001'::uuid, array['c1500002-0000-4000-8000-000000000002', 'c1500001-0000-4000-8000-000000000001']::uuid[], 'gb', 'fr'),
  'no error',
  'an editor reorders the address columns'
);

-- 43.
select is (
  (select address_column_ids from public.datasets__geocoding_bindings where dataset_id = 'c1400001-0000-4000-8000-000000000001'::uuid),
  array['c1500002-0000-4000-8000-000000000002', 'c1500001-0000-4000-8000-000000000001']::uuid[],
  'reordering the address columns persists the new order'
);

-- 44.
select is (
  (select count(*)::integer from public.datasets__geocoded_addresses where dataset_id = 'c1400001-0000-4000-8000-000000000001'::uuid),
  0,
  'changing the address columns deletes the found locations'
);

insert into public.datasets__geocoded_addresses (workspace_id, dataset_id, address_key, address_text, status, latitude, longitude, precision, matched_level, matched_label, confidence, source)
values ('c1100001-0000-4000-8000-000000000001'::uuid, 'c1400001-0000-4000-8000-000000000001'::uuid, 'london, 221b baker street', 'London, 221B Baker Street', 'found', 51.5238, -0.1586, 'address', 0, 'Baker Street', 0.92, 'provider');

-- 45.
select is (
  pg_temp.save_as ('c1000001-0000-4000-8000-000000000001'::uuid, 'c1400001-0000-4000-8000-000000000001'::uuid, array['c1500002-0000-4000-8000-000000000002', 'c1500001-0000-4000-8000-000000000001']::uuid[], 'ie', 'fr'),
  'no error',
  'an editor changes the country'
);

-- 46.
select is (
  (select country_code from public.datasets__geocoding_bindings where dataset_id = 'c1400001-0000-4000-8000-000000000001'::uuid),
  'ie',
  'saving a new country persists the updated country_code'
);

-- 47.
select is (
  (select count(*)::integer from public.datasets__geocoded_addresses where dataset_id = 'c1400001-0000-4000-8000-000000000001'::uuid),
  0,
  'changing the country deletes the found locations'
);

-- Taken names and numbered fallbacks.

-- 48.
select is (
  pg_temp.save_as ('c1000001-0000-4000-8000-000000000001'::uuid, 'c1400002-0000-4000-8000-000000000002'::uuid, array['c1500003-0000-4000-8000-000000000003']::uuid[], 'gb', 'en'),
  'no error',
  'an editor saves settings on a dataset whose names are taken'
);

-- 49.
select is (
  (
    select array_agg(dc.name order by dc.column_idx)
    from public.dataset_columns dc
    where dc.dataset_id = 'c1400002-0000-4000-8000-000000000002'::uuid and dc.column_idx >= 3
  ),
  array['location_latitude', 'location_longitude', 'location_match_2'],
  'a stored column called latitude under any name moves both coordinates to location_ names'
);

-- 50.
select is (
  pg_temp.save_as ('c1000001-0000-4000-8000-000000000001'::uuid, 'c1400007-0000-4000-8000-000000000007'::uuid, array['c1500011-0000-4000-8000-000000000011']::uuid[], 'gb', 'en'),
  'no error',
  'an editor saves settings when location_latitude, location_longitude, and location_match are all taken'
);

-- 51.
select is (
  (
    select array_agg(dc.name order by dc.column_idx)
    from public.dataset_columns dc
    where dc.dataset_id = 'c1400007-0000-4000-8000-000000000007'::uuid and dc.column_idx >= 5
  ),
  array['location_latitude_2', 'location_longitude_2', 'location_match_2'],
  'taken fallback names receive numbered suffixes'
);

-- Membership removal.

-- 52.
select is (
  pg_temp.save_as ('c1000008-0000-4000-8000-000000000008'::uuid, 'c1400008-0000-4000-8000-000000000008'::uuid, array['c1500016-0000-4000-8000-000000000016']::uuid[], 'gb', 'en'),
  'no error',
  'an explicitly shared editor saves settings before membership removal'
);

delete from public.workspace_memberships
where user_id = 'c1000008-0000-4000-8000-000000000008'::uuid;

-- 53.
select is (
  pg_temp.save_as ('c1000008-0000-4000-8000-000000000008'::uuid, 'c1400008-0000-4000-8000-000000000008'::uuid, array['c1500016-0000-4000-8000-000000000016']::uuid[], 'gb', 'fr'),
  '42501:dataset_editor_required',
  'a formerly authorized editor gets the uniform editor error on an existing dataset after membership removal'
);

-- 54.
select is (
  pg_temp.save_as ('c1000008-0000-4000-8000-000000000008'::uuid, 'c1499999-0000-4000-8000-000000000099'::uuid, array['c1500016-0000-4000-8000-000000000016']::uuid[], 'gb', 'fr'),
  '42501:dataset_editor_required',
  'a formerly authorized editor gets the uniform editor error on a missing dataset after membership removal'
);

-- Privileges.

-- 55.
select ok (
  not has_function_privilege ('anon', 'public.rpc_datasets__save_geocoding_binding(uuid, uuid[], text, text)', 'execute'),
  'signed-out visitors cannot save location settings'
);

-- 56.
select ok (
  has_function_privilege ('authenticated', 'public.rpc_datasets__save_geocoding_binding(uuid, uuid[], text, text)', 'execute'),
  'signed-in users can call the save location settings RPC'
);

-- 57.
select ok (
  not has_function_privilege ('service_role', 'public.rpc_datasets__save_geocoding_binding(uuid, uuid[], text, text)', 'execute'),
  'service_role has no execute grant on the save location settings RPC'
);

-- 58.
select is (
  (
    select count(*)::integer
    from unnest(
      array[
        'public.datasets__geocoding_bindings__caller_can_edit_dataset(uuid)',
        'public.datasets__geocoding_bindings__authorize_editor(uuid)',
        'public.datasets__geocoding_bindings__get_free_column_name(uuid, text)',
        'public.datasets__geocoding_bindings__check_settings(uuid[], text, text)',
        'public.datasets__geocoding_bindings__check_address_columns(uuid, uuid[])',
        'public.datasets__geocoding_bindings__add_location_columns(uuid, uuid)'
      ]
    ) as f (sig)
    cross join unnest(array['public', 'anon', 'authenticated', 'service_role']) as r (role_name)
    where has_function_privilege (r.role_name, f.sig, 'execute')
  ),
  0,
  'no Data API role can execute any internal location binding helper directly'
);

select * from finish ();

rollback;
