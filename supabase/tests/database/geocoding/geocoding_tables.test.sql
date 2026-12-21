\set ON_ERROR_STOP on

/**
 * A dataset's location settings and found locations are readable only by
 * signed-in users who may select the dataset, and writable by nobody signed
 * in: writes go through the RPCs and the server. The checks keep each found
 * location consistent with its status and source. Removing one of the three
 * location columns removes the settings and the other two columns, and
 * deleting the dataset removes everything.
 */
begin;

set search_path to extensions, public;

-- Runs a one-value query as the given signed-in user and returns the value
-- as text.
create function pg_temp.query_as (p_user_id uuid, p_sql text) returns text language plpgsql as $$
declare
  v_value text;
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p_user_id, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  execute p_sql into v_value;
  execute 'reset role';
  return v_value;
end;
$$;

-- Runs a statement as the given signed-in user. Returns its error hint, its
-- SQLSTATE when it has no hint, or 'no error'.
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
      return coalesce(nullif(v_hint, ''), v_state);
  end;
  execute 'reset role';
  return 'no error';
end;
$$;

insert into auth.users (id, email, aud, role)
values
  ('b1000000-0000-4000-8000-000000000000'::uuid, 'tables_ws_owner@test.dev', 'authenticated', 'authenticated'),
  ('b1000001-0000-4000-8000-000000000001'::uuid, 'tables_owner@test.dev', 'authenticated', 'authenticated'),
  ('b1000002-0000-4000-8000-000000000002'::uuid, 'tables_viewer@test.dev', 'authenticated', 'authenticated'),
  ('b1000003-0000-4000-8000-000000000003'::uuid, 'tables_outsider@test.dev', 'authenticated', 'authenticated'),
  ('b1000004-0000-4000-8000-000000000004'::uuid, 'tables_unshared_editor@test.dev', 'authenticated', 'authenticated'),
  ('b1000005-0000-4000-8000-000000000005'::uuid, 'tables_shared_editor@test.dev', 'authenticated', 'authenticated')
on conflict (id) do nothing;

-- One user owns the workspace, another member owns the datasets, and an
-- outsider owns a separate workspace.
insert into public.workspaces (id, owner_id, name, slug)
values
  ('b1100001-0000-4000-8000-000000000001'::uuid, 'b1000000-0000-4000-8000-000000000000'::uuid, 'tables ws', 'tables-ws'),
  ('b1100002-0000-4000-8000-000000000002'::uuid, 'b1000003-0000-4000-8000-000000000003'::uuid, 'tables other ws', 'tables-other-ws')
on conflict (id) do nothing;

insert into public.workspace_memberships (id, workspace_id, user_id)
values
  ('b1200000-0000-4000-8000-000000000000'::uuid, 'b1100001-0000-4000-8000-000000000001'::uuid, 'b1000000-0000-4000-8000-000000000000'::uuid),
  ('b1200001-0000-4000-8000-000000000001'::uuid, 'b1100001-0000-4000-8000-000000000001'::uuid, 'b1000001-0000-4000-8000-000000000001'::uuid),
  ('b1200002-0000-4000-8000-000000000002'::uuid, 'b1100001-0000-4000-8000-000000000001'::uuid, 'b1000002-0000-4000-8000-000000000002'::uuid),
  ('b1200003-0000-4000-8000-000000000003'::uuid, 'b1100002-0000-4000-8000-000000000002'::uuid, 'b1000003-0000-4000-8000-000000000003'::uuid),
  ('b1200004-0000-4000-8000-000000000004'::uuid, 'b1100001-0000-4000-8000-000000000001'::uuid, 'b1000004-0000-4000-8000-000000000004'::uuid),
  ('b1200005-0000-4000-8000-000000000005'::uuid, 'b1100001-0000-4000-8000-000000000001'::uuid, 'b1000005-0000-4000-8000-000000000005'::uuid)
on conflict (id) do nothing;

insert into public.user_profiles (id, user_id, workspace_id, membership_id, full_name, display_name)
values
  ('b1300000-0000-4000-8000-000000000000'::uuid, 'b1000000-0000-4000-8000-000000000000'::uuid, 'b1100001-0000-4000-8000-000000000001'::uuid, 'b1200000-0000-4000-8000-000000000000'::uuid, 'Workspace Owner', 'Workspace Owner'),
  ('b1300001-0000-4000-8000-000000000001'::uuid, 'b1000001-0000-4000-8000-000000000001'::uuid, 'b1100001-0000-4000-8000-000000000001'::uuid, 'b1200001-0000-4000-8000-000000000001'::uuid, 'Dataset Owner', 'Dataset Owner'),
  ('b1300002-0000-4000-8000-000000000002'::uuid, 'b1000002-0000-4000-8000-000000000002'::uuid, 'b1100001-0000-4000-8000-000000000001'::uuid, 'b1200002-0000-4000-8000-000000000002'::uuid, 'Viewer', 'Viewer'),
  ('b1300003-0000-4000-8000-000000000003'::uuid, 'b1000003-0000-4000-8000-000000000003'::uuid, 'b1100002-0000-4000-8000-000000000002'::uuid, 'b1200003-0000-4000-8000-000000000003'::uuid, 'Outsider', 'Outsider'),
  ('b1300004-0000-4000-8000-000000000004'::uuid, 'b1000004-0000-4000-8000-000000000004'::uuid, 'b1100001-0000-4000-8000-000000000001'::uuid, 'b1200004-0000-4000-8000-000000000004'::uuid, 'Unshared Editor', 'Unshared Editor'),
  ('b1300005-0000-4000-8000-000000000005'::uuid, 'b1000005-0000-4000-8000-000000000005'::uuid, 'b1100001-0000-4000-8000-000000000001'::uuid, 'b1200005-0000-4000-8000-000000000005'::uuid, 'Shared Editor', 'Shared Editor')
on conflict (id) do nothing;

-- Assign built-in role groups. The dataset owner, unshared editor, and
-- shared editor all hold workspace-wide Global Editor (data_sources: editor,
-- no settings admin). Only the workspace owner holds Global Admin.
update public.workspace_memberships wm
set role_group_id = rg.id
from public.role_groups rg
where
  wm.workspace_id = 'b1100001-0000-4000-8000-000000000001'::uuid and
  rg.workspace_id = wm.workspace_id and
  rg.is_builtin and
  rg.name = case wm.user_id
    when 'b1000000-0000-4000-8000-000000000000'::uuid then 'Global Admin'
    when 'b1000002-0000-4000-8000-000000000002'::uuid then 'Global Viewer'
    else 'Global Editor'
  end;

insert into public.datasets (id, workspace_id, owner_id, owner_profile_id, name, source_type, is_restricted)
values
  ('b1400001-0000-4000-8000-000000000001'::uuid, 'b1100001-0000-4000-8000-000000000001'::uuid, 'b1000001-0000-4000-8000-000000000001'::uuid, 'b1300001-0000-4000-8000-000000000001'::uuid, 'London landmarks', 'csv_file'::public.datasets__source_type, false),
  ('b1400002-0000-4000-8000-000000000002'::uuid, 'b1100001-0000-4000-8000-000000000001'::uuid, 'b1000001-0000-4000-8000-000000000001'::uuid, 'b1300001-0000-4000-8000-000000000001'::uuid, 'Other landmarks', 'csv_file'::public.datasets__source_type, false)
on conflict (id) do nothing;

-- Explicit direct share for the shared editor on the unrestricted dataset.
-- The unshared editor holds the same workspace role group with no share.
insert into public.resource_shares (id, workspace_id, resource_type, resource_id, principal_type, principal_id, role)
values (
  'b1450001-0000-4000-8000-000000000001'::uuid,
  'b1100001-0000-4000-8000-000000000001'::uuid,
  'dataset'::public.resource_type,
  'b1400001-0000-4000-8000-000000000001'::uuid,
  'user'::public.share_principal_type,
  'b1000005-0000-4000-8000-000000000005'::uuid,
  'editor'::public.role_level
)
on conflict (id) do nothing;

-- Two stored address columns, then the three location columns the
-- settings own.
insert into public.dataset_columns (id, dataset_id, workspace_id, original_name, name, original_data_type, detected_data_type, data_type, column_idx)
values
  ('b1500001-0000-4000-8000-000000000001'::uuid, 'b1400001-0000-4000-8000-000000000001'::uuid, 'b1100001-0000-4000-8000-000000000001'::uuid, 'street', 'street', 'VARCHAR', 'VARCHAR', 'varchar', 0),
  ('b1500002-0000-4000-8000-000000000002'::uuid, 'b1400001-0000-4000-8000-000000000001'::uuid, 'b1100001-0000-4000-8000-000000000001'::uuid, 'city', 'city', 'VARCHAR', 'VARCHAR', 'varchar', 1),
  ('b1500003-0000-4000-8000-000000000003'::uuid, 'b1400001-0000-4000-8000-000000000001'::uuid, 'b1100001-0000-4000-8000-000000000001'::uuid, 'latitude', 'latitude', 'DOUBLE', 'DOUBLE', 'double', 2),
  ('b1500004-0000-4000-8000-000000000004'::uuid, 'b1400001-0000-4000-8000-000000000001'::uuid, 'b1100001-0000-4000-8000-000000000001'::uuid, 'longitude', 'longitude', 'DOUBLE', 'DOUBLE', 'double', 3),
  ('b1500005-0000-4000-8000-000000000005'::uuid, 'b1400001-0000-4000-8000-000000000001'::uuid, 'b1100001-0000-4000-8000-000000000001'::uuid, 'location_match', 'location_match', 'VARCHAR', 'VARCHAR', 'varchar', 4)
on conflict (id) do nothing;

insert into public.datasets__geocoding_bindings (id, workspace_id, dataset_id, address_column_ids, country_code, language, latitude_column_id, longitude_column_id, match_column_id, consented_by, consented_at)
values (
  'b1600001-0000-4000-8000-000000000001'::uuid,
  'b1100001-0000-4000-8000-000000000001'::uuid,
  'b1400001-0000-4000-8000-000000000001'::uuid,
  array['b1500001-0000-4000-8000-000000000001', 'b1500002-0000-4000-8000-000000000002']::uuid[],
  'gb',
  'en',
  'b1500003-0000-4000-8000-000000000003'::uuid,
  'b1500004-0000-4000-8000-000000000004'::uuid,
  'b1500005-0000-4000-8000-000000000005'::uuid,
  'b1000001-0000-4000-8000-000000000001'::uuid,
  now()
);

insert into public.datasets__geocoded_addresses (id, workspace_id, dataset_id, address_key, address_text, status, latitude, longitude, precision, matched_level, matched_label, confidence, source)
values
  ('b1700001-0000-4000-8000-000000000001'::uuid, 'b1100001-0000-4000-8000-000000000001'::uuid, 'b1400001-0000-4000-8000-000000000001'::uuid, '221b baker street, london', '221B Baker Street, London', 'found', 51.5238, -0.1586, 'address', 0, 'Baker Street', 0.92, 'provider'),
  ('b1700002-0000-4000-8000-000000000002'::uuid, 'b1100001-0000-4000-8000-000000000001'::uuid, 'b1400001-0000-4000-8000-000000000001'::uuid, 'nowhere lane, london', 'Nowhere Lane, London', 'not_found', null, null, null, null, null, null, 'provider');

select plan (49);

-- Reading.

-- 1.
select is (
  pg_temp.query_as ('b1000001-0000-4000-8000-000000000001'::uuid, $$select count(*) from public.datasets__geocoded_addresses$$),
  '2',
  'the dataset owner reads its found locations'
);

-- 2.
select is (
  pg_temp.query_as ('b1000001-0000-4000-8000-000000000001'::uuid, $$select count(*) from public.datasets__geocoding_bindings$$),
  '1',
  'the dataset owner reads its location settings'
);

-- 3.
select is (
  pg_temp.query_as ('b1000005-0000-4000-8000-000000000005'::uuid, $$select count(*) from public.datasets__geocoded_addresses$$),
  '2',
  'an explicitly shared editor reads the dataset''s found locations'
);

-- 4.
select is (
  pg_temp.query_as ('b1000005-0000-4000-8000-000000000005'::uuid, $$select count(*) from public.datasets__geocoding_bindings$$),
  '1',
  'an explicitly shared editor reads the dataset''s location settings'
);

-- 5.
select is (
  pg_temp.query_as ('b1000002-0000-4000-8000-000000000002'::uuid, $$select count(*) from public.datasets__geocoded_addresses$$),
  '2',
  'a workspace-wide viewer reads an unrestricted dataset''s found locations'
);

-- 6.
select is (
  pg_temp.query_as ('b1000002-0000-4000-8000-000000000002'::uuid, $$select count(*) from public.datasets__geocoding_bindings$$),
  '1',
  'a workspace-wide viewer reads an unrestricted dataset''s location settings'
);

-- 7.
select is (
  pg_temp.query_as ('b1000004-0000-4000-8000-000000000004'::uuid, $$select count(*) from public.datasets__geocoded_addresses$$),
  '0',
  'an unshared workspace-wide editor sees no found locations on another member''s unrestricted dataset'
);

-- 8.
select is (
  pg_temp.query_as ('b1000004-0000-4000-8000-000000000004'::uuid, $$select count(*) from public.datasets__geocoding_bindings$$),
  '0',
  'an unshared workspace-wide editor sees no location settings on another member''s unrestricted dataset'
);

-- 9.
select is (
  pg_temp.query_as ('b1000003-0000-4000-8000-000000000003'::uuid, $$select count(*) from public.datasets__geocoded_addresses$$),
  '0',
  'an outsider sees none of the dataset''s found locations'
);

-- 10.
select is (
  pg_temp.query_as ('b1000003-0000-4000-8000-000000000003'::uuid, $$select count(*) from public.datasets__geocoding_bindings$$),
  '0',
  'an outsider sees none of the dataset''s location settings'
);

-- Direct writes.

-- 11.
select is (
  pg_temp.error_as (
    'b1000001-0000-4000-8000-000000000001'::uuid,
    $$insert into public.datasets__geocoded_addresses (workspace_id, dataset_id, address_key, address_text, status, source) values ('b1100001-0000-4000-8000-000000000001'::uuid, 'b1400001-0000-4000-8000-000000000001'::uuid, 'tower of london, london', 'Tower of London, London', 'not_found', 'provider')$$
  ),
  '42501',
  'the dataset owner cannot insert a found location directly'
);

-- 12.
select is (
  pg_temp.error_as (
    'b1000001-0000-4000-8000-000000000001'::uuid,
    $$update public.datasets__geocoded_addresses set matched_label = 'Tampered'$$
  ),
  '42501',
  'the dataset owner cannot update a found location directly'
);

-- 13.
select is (
  pg_temp.error_as (
    'b1000001-0000-4000-8000-000000000001'::uuid,
    $$delete from public.datasets__geocoded_addresses$$
  ),
  '42501',
  'the dataset owner cannot delete a found location directly'
);

-- 14.
select is (
  pg_temp.error_as (
    'b1000002-0000-4000-8000-000000000002'::uuid,
    $$insert into public.datasets__geocoded_addresses (workspace_id, dataset_id, address_key, address_text, status, source) values ('b1100001-0000-4000-8000-000000000001'::uuid, 'b1400001-0000-4000-8000-000000000001'::uuid, 'tower of london, london', 'Tower of London, London', 'not_found', 'provider')$$
  ),
  '42501',
  'a viewer cannot insert a found location directly'
);

-- 15.
select is (
  pg_temp.error_as (
    'b1000002-0000-4000-8000-000000000002'::uuid,
    $$update public.datasets__geocoded_addresses set matched_label = 'Tampered'$$
  ),
  '42501',
  'a viewer cannot update a found location directly'
);

-- 16.
select is (
  pg_temp.error_as (
    'b1000002-0000-4000-8000-000000000002'::uuid,
    $$delete from public.datasets__geocoded_addresses$$
  ),
  '42501',
  'a viewer cannot delete a found location directly'
);

-- 17.
select is (
  pg_temp.error_as (
    'b1000001-0000-4000-8000-000000000001'::uuid,
    $$insert into public.datasets__geocoding_bindings (workspace_id, dataset_id, address_column_ids, country_code, language, latitude_column_id, longitude_column_id, match_column_id, consented_by, consented_at) values ('b1100001-0000-4000-8000-000000000001'::uuid, 'b1400002-0000-4000-8000-000000000002'::uuid, array['b1500001-0000-4000-8000-000000000001']::uuid[], 'gb', 'en', 'b1500003-0000-4000-8000-000000000003'::uuid, 'b1500004-0000-4000-8000-000000000004'::uuid, 'b1500005-0000-4000-8000-000000000005'::uuid, 'b1000001-0000-4000-8000-000000000001'::uuid, now())$$
  ),
  '42501',
  'the dataset owner cannot insert location settings directly'
);

-- 18.
select is (
  pg_temp.error_as (
    'b1000001-0000-4000-8000-000000000001'::uuid,
    $$update public.datasets__geocoding_bindings set language = 'fr'$$
  ),
  '42501',
  'the dataset owner cannot update location settings directly'
);

-- 19.
select is (
  pg_temp.error_as (
    'b1000001-0000-4000-8000-000000000001'::uuid,
    $$delete from public.datasets__geocoding_bindings$$
  ),
  '42501',
  'the dataset owner cannot delete location settings directly'
);

-- 20.
select is (
  pg_temp.error_as (
    'b1000002-0000-4000-8000-000000000002'::uuid,
    $$insert into public.datasets__geocoding_bindings (workspace_id, dataset_id, address_column_ids, country_code, language, latitude_column_id, longitude_column_id, match_column_id, consented_by, consented_at) values ('b1100001-0000-4000-8000-000000000001'::uuid, 'b1400002-0000-4000-8000-000000000002'::uuid, array['b1500001-0000-4000-8000-000000000001']::uuid[], 'gb', 'en', 'b1500003-0000-4000-8000-000000000003'::uuid, 'b1500004-0000-4000-8000-000000000004'::uuid, 'b1500005-0000-4000-8000-000000000005'::uuid, 'b1000002-0000-4000-8000-000000000002'::uuid, now())$$
  ),
  '42501',
  'a viewer cannot insert location settings directly'
);

-- 21.
select is (
  pg_temp.error_as (
    'b1000002-0000-4000-8000-000000000002'::uuid,
    $$update public.datasets__geocoding_bindings set language = 'fr'$$
  ),
  '42501',
  'a viewer cannot update location settings directly'
);

-- 22.
select is (
  pg_temp.error_as (
    'b1000002-0000-4000-8000-000000000002'::uuid,
    $$delete from public.datasets__geocoding_bindings$$
  ),
  '42501',
  'a viewer cannot delete location settings directly'
);

-- Found locations constraints and foreign keys.

-- 23.
select throws_ok (
  $$insert into public.datasets__geocoded_addresses (workspace_id, dataset_id, address_key, address_text, status, source) values ('b1100001-0000-4000-8000-000000000001'::uuid, 'b1400001-0000-4000-8000-000000000001'::uuid, '', 'Tower of London, London', 'not_found', 'provider')$$,
  '23514',
  null,
  'a blank address key is refused'
);

-- 24.
select throws_ok (
  $$insert into public.datasets__geocoded_addresses (workspace_id, dataset_id, address_key, address_text, status, source) values ('b1100001-0000-4000-8000-000000000001'::uuid, 'b1400001-0000-4000-8000-000000000001'::uuid, 'tower of london, london', '', 'not_found', 'provider')$$,
  '23514',
  null,
  'a blank address text is refused'
);

-- 25.
select throws_ok (
  $$insert into public.datasets__geocoded_addresses (workspace_id, dataset_id, address_key, address_text, status, source) values ('b1100001-0000-4000-8000-000000000001'::uuid, 'b1400001-0000-4000-8000-000000000001'::uuid, 'tower of london, london', 'Tower of London, London', 'found', 'provider')$$,
  '23514',
  null,
  'a found location needs coordinates'
);

-- 26.
select throws_ok (
  $$insert into public.datasets__geocoded_addresses (workspace_id, dataset_id, address_key, address_text, status, latitude, longitude, source) values ('b1100001-0000-4000-8000-000000000001'::uuid, 'b1400001-0000-4000-8000-000000000001'::uuid, 'tower of london, london', 'Tower of London, London', 'not_found', 51.5081, -0.0759, 'provider')$$,
  '23514',
  null,
  'an address that was not found has no coordinates'
);

-- 27.
select throws_ok (
  $$insert into public.datasets__geocoded_addresses (workspace_id, dataset_id, address_key, address_text, status, latitude, longitude, precision, source) values ('b1100001-0000-4000-8000-000000000001'::uuid, 'b1400001-0000-4000-8000-000000000001'::uuid, 'tower of london, london', 'Tower of London, London', 'found', 51.5081, -0.0759, 'address', 'manual')$$,
  '23514',
  null,
  'a location placed by hand has no precision'
);

-- 28.
select throws_ok (
  $$insert into public.datasets__geocoded_addresses (workspace_id, dataset_id, address_key, address_text, status, source) values ('b1100001-0000-4000-8000-000000000001'::uuid, 'b1400001-0000-4000-8000-000000000001'::uuid, 'tower of london, london', 'Tower of London, London', 'not_found', 'manual')$$,
  '23514',
  null,
  'a location placed by hand must be found'
);

-- 29.
select throws_ok (
  $$insert into public.datasets__geocoded_addresses (workspace_id, dataset_id, address_key, address_text, status, latitude, longitude, source) values ('b1100001-0000-4000-8000-000000000001'::uuid, 'b1400001-0000-4000-8000-000000000001'::uuid, 'tower of london, london', 'Tower of London, London', 'found', 91, -0.0759, 'provider')$$,
  '23514',
  null,
  'a latitude above 90 is refused'
);

-- 30.
select throws_ok (
  $$insert into public.datasets__geocoded_addresses (workspace_id, dataset_id, address_key, address_text, status, latitude, longitude, source) values ('b1100001-0000-4000-8000-000000000001'::uuid, 'b1400001-0000-4000-8000-000000000001'::uuid, 'tower of london, london', 'Tower of London, London', 'found', 51.5081, -181, 'provider')$$,
  '23514',
  null,
  'a longitude below -180 is refused'
);

-- 31.
select throws_ok (
  $$insert into public.datasets__geocoded_addresses (workspace_id, dataset_id, address_key, address_text, status, latitude, longitude, matched_level, source) values ('b1100001-0000-4000-8000-000000000001'::uuid, 'b1400001-0000-4000-8000-000000000001'::uuid, 'tower of london, london', 'Tower of London, London', 'found', 51.5081, -0.0759, 3, 'provider')$$,
  '23514',
  null,
  'a matched level outside 0 to 2 is refused'
);

-- 32.
select throws_ok (
  $$insert into public.datasets__geocoded_addresses (workspace_id, dataset_id, address_key, address_text, status, latitude, longitude, confidence, source) values ('b1100001-0000-4000-8000-000000000001'::uuid, 'b1400001-0000-4000-8000-000000000001'::uuid, 'tower of london, london', 'Tower of London, London', 'found', 51.5081, -0.0759, 1.1, 'provider')$$,
  '23514',
  null,
  'a confidence outside 0 to 1 is refused'
);

-- 33.
select throws_ok (
  $$insert into public.datasets__geocoded_addresses (workspace_id, dataset_id, address_key, address_text, status, source) values ('b1100001-0000-4000-8000-000000000001'::uuid, 'b1400001-0000-4000-8000-000000000001'::uuid, '221b baker street, london', '221B Baker Street, London', 'not_found', 'provider')$$,
  '23505',
  null,
  'one dataset has one found location per address key'
);

-- 34.
select throws_ok (
  $$insert into public.datasets__geocoded_addresses (workspace_id, dataset_id, address_key, address_text, status, source) values ('b1100002-0000-4000-8000-000000000002'::uuid, 'b1400001-0000-4000-8000-000000000001'::uuid, 'tower of london, london', 'Tower of London, London', 'not_found', 'provider')$$,
  '23503',
  null,
  'a found location must belong to its dataset''s workspace'
);

-- 35.
select lives_ok (
  $$insert into public.datasets__geocoded_addresses (workspace_id, dataset_id, address_key, address_text, status, latitude, longitude, matched_label, source) values ('b1100001-0000-4000-8000-000000000001'::uuid, 'b1400001-0000-4000-8000-000000000001'::uuid, 'big ben, london', 'Big Ben, London', 'found', 51.5007, -0.1246, 'Big Ben', 'manual')$$,
  'a valid location placed by hand is accepted'
);

-- Location settings constraints and foreign keys.

-- 36.
select throws_ok (
  $$insert into public.datasets__geocoding_bindings (workspace_id, dataset_id, address_column_ids, country_code, language, latitude_column_id, longitude_column_id, match_column_id, consented_by, consented_at) values ('b1100001-0000-4000-8000-000000000001'::uuid, 'b1400002-0000-4000-8000-000000000002'::uuid, array(select gen_random_uuid() from generate_series(1, 7)), 'gb', 'en', 'b1500003-0000-4000-8000-000000000003'::uuid, 'b1500004-0000-4000-8000-000000000004'::uuid, 'b1500005-0000-4000-8000-000000000005'::uuid, 'b1000001-0000-4000-8000-000000000001'::uuid, now())$$,
  '23514',
  null,
  'location settings use at most six address columns'
);

-- 37.
select throws_ok (
  $$insert into public.datasets__geocoding_bindings (workspace_id, dataset_id, address_column_ids, country_code, language, latitude_column_id, longitude_column_id, match_column_id, consented_by, consented_at) values ('b1100001-0000-4000-8000-000000000001'::uuid, 'b1400002-0000-4000-8000-000000000002'::uuid, '{}'::uuid[], 'gb', 'en', 'b1500003-0000-4000-8000-000000000003'::uuid, 'b1500004-0000-4000-8000-000000000004'::uuid, 'b1500005-0000-4000-8000-000000000005'::uuid, 'b1000001-0000-4000-8000-000000000001'::uuid, now())$$,
  '23514',
  null,
  'location settings require at least one address column'
);

-- 38.
select throws_ok (
  $$insert into public.datasets__geocoding_bindings (workspace_id, dataset_id, address_column_ids, country_code, language, latitude_column_id, longitude_column_id, match_column_id, consented_by, consented_at) values ('b1100001-0000-4000-8000-000000000001'::uuid, 'b1400002-0000-4000-8000-000000000002'::uuid, array[null::uuid], 'gb', 'en', 'b1500003-0000-4000-8000-000000000003'::uuid, 'b1500004-0000-4000-8000-000000000004'::uuid, 'b1500005-0000-4000-8000-000000000005'::uuid, 'b1000001-0000-4000-8000-000000000001'::uuid, now())$$,
  '23514',
  null,
  'location settings refuse null entries in address_column_ids'
);

-- 39.
select throws_ok (
  $$insert into public.datasets__geocoding_bindings (workspace_id, dataset_id, address_column_ids, country_code, language, latitude_column_id, longitude_column_id, match_column_id, consented_by, consented_at) values ('b1100001-0000-4000-8000-000000000001'::uuid, 'b1400002-0000-4000-8000-000000000002'::uuid, array['b1500001-0000-4000-8000-000000000001']::uuid[], 'GB', 'en', 'b1500003-0000-4000-8000-000000000003'::uuid, 'b1500004-0000-4000-8000-000000000004'::uuid, 'b1500005-0000-4000-8000-000000000005'::uuid, 'b1000001-0000-4000-8000-000000000001'::uuid, now())$$,
  '23514',
  null,
  'the country code is two lowercase letters'
);

-- 40.
select throws_ok (
  $$insert into public.datasets__geocoding_bindings (workspace_id, dataset_id, address_column_ids, country_code, language, latitude_column_id, longitude_column_id, match_column_id, consented_by, consented_at) values ('b1100001-0000-4000-8000-000000000001'::uuid, 'b1400002-0000-4000-8000-000000000002'::uuid, array['b1500001-0000-4000-8000-000000000001']::uuid[], 'gb', 'EN', 'b1500003-0000-4000-8000-000000000003'::uuid, 'b1500004-0000-4000-8000-000000000004'::uuid, 'b1500005-0000-4000-8000-000000000005'::uuid, 'b1000001-0000-4000-8000-000000000001'::uuid, now())$$,
  '23514',
  null,
  'the language code is two lowercase letters'
);

-- 41.
select throws_ok (
  $$insert into public.datasets__geocoding_bindings (workspace_id, dataset_id, address_column_ids, country_code, language, latitude_column_id, longitude_column_id, match_column_id, consented_by, consented_at) values ('b1100001-0000-4000-8000-000000000001'::uuid, 'b1400001-0000-4000-8000-000000000001'::uuid, array['b1500001-0000-4000-8000-000000000001']::uuid[], 'gb', 'en', 'b1500003-0000-4000-8000-000000000003'::uuid, 'b1500004-0000-4000-8000-000000000004'::uuid, 'b1500005-0000-4000-8000-000000000005'::uuid, 'b1000001-0000-4000-8000-000000000001'::uuid, now())$$,
  '23505',
  null,
  'one dataset has at most one location settings row'
);

-- 42.
select throws_ok (
  $$insert into public.datasets__geocoding_bindings (workspace_id, dataset_id, address_column_ids, country_code, language, latitude_column_id, longitude_column_id, match_column_id, consented_by, consented_at) values ('b1100002-0000-4000-8000-000000000002'::uuid, 'b1400002-0000-4000-8000-000000000002'::uuid, array['b1500001-0000-4000-8000-000000000001']::uuid[], 'gb', 'en', 'b1500003-0000-4000-8000-000000000003'::uuid, 'b1500004-0000-4000-8000-000000000004'::uuid, 'b1500005-0000-4000-8000-000000000005'::uuid, 'b1000001-0000-4000-8000-000000000001'::uuid, now())$$,
  '23503',
  null,
  'location settings must belong to their dataset''s workspace'
);

-- 43.
select throws_ok (
  $$insert into public.datasets__geocoding_bindings (workspace_id, dataset_id, address_column_ids, country_code, language, latitude_column_id, longitude_column_id, match_column_id, consented_by, consented_at) values ('b1100001-0000-4000-8000-000000000001'::uuid, 'b1400002-0000-4000-8000-000000000002'::uuid, array['b1500001-0000-4000-8000-000000000001']::uuid[], 'gb', 'en', 'b1599999-0000-4000-8000-000000000099'::uuid, 'b1500004-0000-4000-8000-000000000004'::uuid, 'b1500005-0000-4000-8000-000000000005'::uuid, 'b1000001-0000-4000-8000-000000000001'::uuid, now())$$,
  '23503',
  null,
  'location settings require existing location columns'
);

-- Removing a location column, then the dataset.

-- 44.
select lives_ok (
  $$delete from public.dataset_columns where id = 'b1500003-0000-4000-8000-000000000003'::uuid$$,
  'a location column can be removed'
);

-- 45.
select is (
  (select count(*)::integer from public.datasets__geocoding_bindings where dataset_id = 'b1400001-0000-4000-8000-000000000001'::uuid),
  0,
  'removing a location column removes the location settings'
);

-- 46.
select is (
  (select array_agg(dc.name order by dc.column_idx) from public.dataset_columns dc where dc.dataset_id = 'b1400001-0000-4000-8000-000000000001'::uuid),
  array['street', 'city'],
  'the other two location columns go with the settings, and the stored columns stay'
);

-- 47.
select lives_ok (
  $$delete from public.datasets where id = 'b1400001-0000-4000-8000-000000000001'::uuid$$,
  'a dataset with found locations can be deleted'
);

-- 48.
select is (
  (select count(*)::integer from public.datasets__geocoded_addresses where dataset_id = 'b1400001-0000-4000-8000-000000000001'::uuid),
  0,
  'deleting a dataset deletes its found locations'
);

-- 49.
select ok (
  not has_function_privilege (
    'authenticated',
    'public.datasets__geocoding_bindings__delete_location_columns()',
    'execute'
  ),
  'signed-in users cannot call the binding cleanup trigger function'
);

select * from finish ();

rollback;
