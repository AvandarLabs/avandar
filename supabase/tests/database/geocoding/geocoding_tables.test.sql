\set ON_ERROR_STOP on

/**
 * A dataset's location settings and found locations are readable only by
 * signed-in users who may select the dataset, and writable by nobody signed
 * in: writes go through the RPCs and the server. The checks keep each found
 * location consistent with its status, source, and byte limit, and bind
 * location columns to their dataset. Bound location columns are protected
 * against unauthorized updates or deletions and cannot change their identity
 * or parent while bound. Removing one of the three location columns or
 * deleting the settings removes the settings, the other two columns, and the
 * dataset's found locations, and deleting the dataset removes everything.
 */
begin;

set search_path to extensions, public;

/**
 * Runs a one-value query as the given signed-in user and returns the value
 * as text, or `error:SQLSTATE` if the query raises.
 */
create function pg_temp.query_as (p_user_id uuid, p_sql text) returns text language plpgsql as $$
declare
  v_value text;
  v_state text;
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p_user_id, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  begin
    execute p_sql into v_value;
  exception
    when others then
      get stacked diagnostics v_state = returned_sqlstate;
      execute 'reset role';
      return 'error:' || v_state;
  end;
  execute 'reset role';
  return v_value;
end;
$$;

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

insert into auth.users (id, email, aud, role)
values
  ('b1000000-0000-4000-8000-000000000000'::uuid, 'tables_ws_owner@test.dev', 'authenticated', 'authenticated'),
  ('b1000001-0000-4000-8000-000000000001'::uuid, 'tables_owner@test.dev', 'authenticated', 'authenticated'),
  ('b1000002-0000-4000-8000-000000000002'::uuid, 'tables_viewer@test.dev', 'authenticated', 'authenticated'),
  ('b1000003-0000-4000-8000-000000000003'::uuid, 'tables_outsider@test.dev', 'authenticated', 'authenticated'),
  ('b1000004-0000-4000-8000-000000000004'::uuid, 'tables_unshared_editor@test.dev', 'authenticated', 'authenticated'),
  ('b1000005-0000-4000-8000-000000000005'::uuid, 'tables_shared_editor@test.dev', 'authenticated', 'authenticated'),
  ('b1000006-0000-4000-8000-000000000006'::uuid, 'tables_zero_member@test.dev', 'authenticated', 'authenticated'),
  ('b1000007-0000-4000-8000-000000000007'::uuid, 'tables_removed_member@test.dev', 'authenticated', 'authenticated'),
  ('b1000008-0000-4000-8000-000000000008'::uuid, 'tables_hidden_ds_admin@test.dev', 'authenticated', 'authenticated')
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
  ('b1200005-0000-4000-8000-000000000005'::uuid, 'b1100001-0000-4000-8000-000000000001'::uuid, 'b1000005-0000-4000-8000-000000000005'::uuid),
  ('b1200007-0000-4000-8000-000000000007'::uuid, 'b1100001-0000-4000-8000-000000000001'::uuid, 'b1000007-0000-4000-8000-000000000007'::uuid),
  ('b1200008-0000-4000-8000-000000000008'::uuid, 'b1100001-0000-4000-8000-000000000001'::uuid, 'b1000008-0000-4000-8000-000000000008'::uuid)
on conflict (id) do nothing;

insert into public.user_profiles (id, user_id, workspace_id, membership_id, full_name, display_name)
values
  ('b1300000-0000-4000-8000-000000000000'::uuid, 'b1000000-0000-4000-8000-000000000000'::uuid, 'b1100001-0000-4000-8000-000000000001'::uuid, 'b1200000-0000-4000-8000-000000000000'::uuid, 'Workspace Owner', 'Workspace Owner'),
  ('b1300001-0000-4000-8000-000000000001'::uuid, 'b1000001-0000-4000-8000-000000000001'::uuid, 'b1100001-0000-4000-8000-000000000001'::uuid, 'b1200001-0000-4000-8000-000000000001'::uuid, 'Dataset Owner', 'Dataset Owner'),
  ('b1300002-0000-4000-8000-000000000002'::uuid, 'b1000002-0000-4000-8000-000000000002'::uuid, 'b1100001-0000-4000-8000-000000000001'::uuid, 'b1200002-0000-4000-8000-000000000002'::uuid, 'Viewer', 'Viewer'),
  ('b1300003-0000-4000-8000-000000000003'::uuid, 'b1000003-0000-4000-8000-000000000003'::uuid, 'b1100002-0000-4000-8000-000000000002'::uuid, 'b1200003-0000-4000-8000-000000000003'::uuid, 'Outsider', 'Outsider'),
  ('b1300004-0000-4000-8000-000000000004'::uuid, 'b1000004-0000-4000-8000-000000000004'::uuid, 'b1100001-0000-4000-8000-000000000001'::uuid, 'b1200004-0000-4000-8000-000000000004'::uuid, 'Unshared Editor', 'Unshared Editor'),
  ('b1300005-0000-4000-8000-000000000005'::uuid, 'b1000005-0000-4000-8000-000000000005'::uuid, 'b1100001-0000-4000-8000-000000000001'::uuid, 'b1200005-0000-4000-8000-000000000005'::uuid, 'Shared Editor', 'Shared Editor'),
  ('b1300007-0000-4000-8000-000000000007'::uuid, 'b1000007-0000-4000-8000-000000000007'::uuid, 'b1100001-0000-4000-8000-000000000001'::uuid, 'b1200007-0000-4000-8000-000000000007'::uuid, 'Removed Member', 'Removed Member'),
  ('b1300008-0000-4000-8000-000000000008'::uuid, 'b1000008-0000-4000-8000-000000000008'::uuid, 'b1100001-0000-4000-8000-000000000001'::uuid, 'b1200008-0000-4000-8000-000000000008'::uuid, 'Hidden Data Sources Admin', 'Hidden Data Sources Admin')
on conflict (id) do nothing;

-- Custom role group with data_sources admin and no settings role.
insert into public.role_groups (id, workspace_id, name, is_builtin)
values
  ('b1250001-0000-4000-8000-000000000001'::uuid, 'b1100001-0000-4000-8000-000000000001'::uuid, 'Data Sources Admin Only', false)
on conflict (id) do nothing;

insert into public.role_group_app_roles (id, role_group_id, app, role)
values
  ('b1260001-0000-4000-8000-000000000001'::uuid, 'b1250001-0000-4000-8000-000000000001'::uuid, 'data_sources'::public.app_type, 'admin'::public.role_level)
on conflict (id) do nothing;

-- Assign built-in role groups. The dataset owner, unshared editor, and
-- shared editor all hold workspace-wide Global Editor (data_sources: editor,
-- no settings admin). The viewer and removed member (b1000007, before
-- membership removal) hold Global Viewer. Only the workspace owner holds
-- Global Admin. The hidden data_sources admin receives the custom group.
update public.workspace_memberships wm
set role_group_id = rg.id
from public.role_groups rg
where
  wm.workspace_id = 'b1100001-0000-4000-8000-000000000001'::uuid and
  wm.user_id <> 'b1000008-0000-4000-8000-000000000008'::uuid and
  rg.workspace_id = wm.workspace_id and
  rg.is_builtin and
  rg.name = case wm.user_id
    when 'b1000000-0000-4000-8000-000000000000'::uuid then 'Global Admin'
    when 'b1000002-0000-4000-8000-000000000002'::uuid then 'Global Viewer'
    when 'b1000007-0000-4000-8000-000000000007'::uuid then 'Global Viewer'
    else 'Global Editor'
  end;

update public.workspace_memberships
set role_group_id = 'b1250001-0000-4000-8000-000000000001'::uuid
where id = 'b1200008-0000-4000-8000-000000000008'::uuid;

insert into public.datasets (id, workspace_id, owner_id, owner_profile_id, name, source_type, is_restricted)
values
  ('b1400001-0000-4000-8000-000000000001'::uuid, 'b1100001-0000-4000-8000-000000000001'::uuid, 'b1000001-0000-4000-8000-000000000001'::uuid, 'b1300001-0000-4000-8000-000000000001'::uuid, 'London landmarks', 'csv_file'::public.datasets__source_type, false),
  ('b1400002-0000-4000-8000-000000000002'::uuid, 'b1100001-0000-4000-8000-000000000001'::uuid, 'b1000001-0000-4000-8000-000000000001'::uuid, 'b1300001-0000-4000-8000-000000000001'::uuid, 'Other landmarks', 'csv_file'::public.datasets__source_type, false),
  ('b1400003-0000-4000-8000-000000000003'::uuid, 'b1100001-0000-4000-8000-000000000001'::uuid, 'b1000001-0000-4000-8000-000000000001'::uuid, 'b1300001-0000-4000-8000-000000000001'::uuid, 'Private landmarks', 'csv_file'::public.datasets__source_type, true),
  ('b1400004-0000-4000-8000-000000000004'::uuid, 'b1100001-0000-4000-8000-000000000001'::uuid, 'b1000001-0000-4000-8000-000000000001'::uuid, 'b1300001-0000-4000-8000-000000000001'::uuid, 'Restricted shared landmarks', 'csv_file'::public.datasets__source_type, true),
  ('b1400005-0000-4000-8000-000000000005'::uuid, 'b1100001-0000-4000-8000-000000000001'::uuid, 'b1000001-0000-4000-8000-000000000001'::uuid, 'b1300001-0000-4000-8000-000000000001'::uuid, 'Admin cascade dataset', 'csv_file'::public.datasets__source_type, false),
  ('b1400006-0000-4000-8000-000000000006'::uuid, 'b1100001-0000-4000-8000-000000000001'::uuid, 'b1000001-0000-4000-8000-000000000001'::uuid, 'b1300001-0000-4000-8000-000000000001'::uuid, 'Direct delete binding dataset', 'csv_file'::public.datasets__source_type, false)
on conflict (id) do nothing;

-- Explicit direct shares: one on the unrestricted dataset and one on the
-- restricted shared dataset. The private dataset carries zero shares.
insert into public.resource_shares (id, workspace_id, resource_type, resource_id, principal_type, principal_id, role)
values
  (
    'b1450001-0000-4000-8000-000000000001'::uuid,
    'b1100001-0000-4000-8000-000000000001'::uuid,
    'dataset'::public.resource_type,
    'b1400001-0000-4000-8000-000000000001'::uuid,
    'user'::public.share_principal_type,
    'b1000005-0000-4000-8000-000000000005'::uuid,
    'editor'::public.role_level
  ),
  (
    'b1450002-0000-4000-8000-000000000002'::uuid,
    'b1100001-0000-4000-8000-000000000001'::uuid,
    'dataset'::public.resource_type,
    'b1400004-0000-4000-8000-000000000004'::uuid,
    'user'::public.share_principal_type,
    'b1000005-0000-4000-8000-000000000005'::uuid,
    'viewer'::public.role_level
  ),
  (
    'b1450003-0000-4000-8000-000000000003'::uuid,
    'b1100001-0000-4000-8000-000000000001'::uuid,
    'dataset'::public.resource_type,
    'b1400001-0000-4000-8000-000000000001'::uuid,
    'user'::public.share_principal_type,
    'b1000007-0000-4000-8000-000000000007'::uuid,
    'viewer'::public.role_level
  )
on conflict (id) do nothing;

-- Each dataset has two stored address columns followed by its own three
-- location columns. Dataset 1 also has an extra non-location column.
insert into public.dataset_columns (id, dataset_id, workspace_id, original_name, name, original_data_type, detected_data_type, data_type, column_idx)
values
  ('b1500001-0000-4000-8000-000000000001'::uuid, 'b1400001-0000-4000-8000-000000000001'::uuid, 'b1100001-0000-4000-8000-000000000001'::uuid, 'street', 'street', 'VARCHAR', 'VARCHAR', 'varchar', 0),
  ('b1500002-0000-4000-8000-000000000002'::uuid, 'b1400001-0000-4000-8000-000000000001'::uuid, 'b1100001-0000-4000-8000-000000000001'::uuid, 'city', 'city', 'VARCHAR', 'VARCHAR', 'varchar', 1),
  ('b1500003-0000-4000-8000-000000000003'::uuid, 'b1400001-0000-4000-8000-000000000001'::uuid, 'b1100001-0000-4000-8000-000000000001'::uuid, 'latitude', 'latitude', 'DOUBLE', 'DOUBLE', 'double', 2),
  ('b1500004-0000-4000-8000-000000000004'::uuid, 'b1400001-0000-4000-8000-000000000001'::uuid, 'b1100001-0000-4000-8000-000000000001'::uuid, 'longitude', 'longitude', 'DOUBLE', 'DOUBLE', 'double', 3),
  ('b1500005-0000-4000-8000-000000000005'::uuid, 'b1400001-0000-4000-8000-000000000001'::uuid, 'b1100001-0000-4000-8000-000000000001'::uuid, 'location_match', 'location_match', 'VARCHAR', 'VARCHAR', 'varchar', 4),
  ('b1500006-0000-4000-8000-000000000006'::uuid, 'b1400001-0000-4000-8000-000000000001'::uuid, 'b1100001-0000-4000-8000-000000000001'::uuid, 'notes', 'notes', 'VARCHAR', 'VARCHAR', 'varchar', 5),
  ('b1520001-0000-4000-8000-000000000001'::uuid, 'b1400002-0000-4000-8000-000000000002'::uuid, 'b1100001-0000-4000-8000-000000000001'::uuid, 'street', 'street', 'VARCHAR', 'VARCHAR', 'varchar', 0),
  ('b1520002-0000-4000-8000-000000000002'::uuid, 'b1400002-0000-4000-8000-000000000002'::uuid, 'b1100001-0000-4000-8000-000000000001'::uuid, 'city', 'city', 'VARCHAR', 'VARCHAR', 'varchar', 1),
  ('b1520003-0000-4000-8000-000000000003'::uuid, 'b1400002-0000-4000-8000-000000000002'::uuid, 'b1100001-0000-4000-8000-000000000001'::uuid, 'latitude', 'latitude', 'DOUBLE', 'DOUBLE', 'double', 2),
  ('b1520004-0000-4000-8000-000000000004'::uuid, 'b1400002-0000-4000-8000-000000000002'::uuid, 'b1100001-0000-4000-8000-000000000001'::uuid, 'longitude', 'longitude', 'DOUBLE', 'DOUBLE', 'double', 3),
  ('b1520005-0000-4000-8000-000000000005'::uuid, 'b1400002-0000-4000-8000-000000000002'::uuid, 'b1100001-0000-4000-8000-000000000001'::uuid, 'location_match', 'location_match', 'VARCHAR', 'VARCHAR', 'varchar', 4),
  ('b1530001-0000-4000-8000-000000000001'::uuid, 'b1400003-0000-4000-8000-000000000003'::uuid, 'b1100001-0000-4000-8000-000000000001'::uuid, 'street', 'street', 'VARCHAR', 'VARCHAR', 'varchar', 0),
  ('b1530002-0000-4000-8000-000000000002'::uuid, 'b1400003-0000-4000-8000-000000000003'::uuid, 'b1100001-0000-4000-8000-000000000001'::uuid, 'city', 'city', 'VARCHAR', 'VARCHAR', 'varchar', 1),
  ('b1530003-0000-4000-8000-000000000003'::uuid, 'b1400003-0000-4000-8000-000000000003'::uuid, 'b1100001-0000-4000-8000-000000000001'::uuid, 'latitude', 'latitude', 'DOUBLE', 'DOUBLE', 'double', 2),
  ('b1530004-0000-4000-8000-000000000004'::uuid, 'b1400003-0000-4000-8000-000000000003'::uuid, 'b1100001-0000-4000-8000-000000000001'::uuid, 'longitude', 'longitude', 'DOUBLE', 'DOUBLE', 'double', 3),
  ('b1530005-0000-4000-8000-000000000005'::uuid, 'b1400003-0000-4000-8000-000000000003'::uuid, 'b1100001-0000-4000-8000-000000000001'::uuid, 'location_match', 'location_match', 'VARCHAR', 'VARCHAR', 'varchar', 4),
  ('b1540001-0000-4000-8000-000000000001'::uuid, 'b1400004-0000-4000-8000-000000000004'::uuid, 'b1100001-0000-4000-8000-000000000001'::uuid, 'street', 'street', 'VARCHAR', 'VARCHAR', 'varchar', 0),
  ('b1540002-0000-4000-8000-000000000002'::uuid, 'b1400004-0000-4000-8000-000000000004'::uuid, 'b1100001-0000-4000-8000-000000000001'::uuid, 'city', 'city', 'VARCHAR', 'VARCHAR', 'varchar', 1),
  ('b1540003-0000-4000-8000-000000000003'::uuid, 'b1400004-0000-4000-8000-000000000004'::uuid, 'b1100001-0000-4000-8000-000000000001'::uuid, 'latitude', 'latitude', 'DOUBLE', 'DOUBLE', 'double', 2),
  ('b1540004-0000-4000-8000-000000000004'::uuid, 'b1400004-0000-4000-8000-000000000004'::uuid, 'b1100001-0000-4000-8000-000000000001'::uuid, 'longitude', 'longitude', 'DOUBLE', 'DOUBLE', 'double', 3),
  ('b1540005-0000-4000-8000-000000000005'::uuid, 'b1400004-0000-4000-8000-000000000004'::uuid, 'b1100001-0000-4000-8000-000000000001'::uuid, 'location_match', 'location_match', 'VARCHAR', 'VARCHAR', 'varchar', 4),
  ('b1550001-0000-4000-8000-000000000001'::uuid, 'b1400005-0000-4000-8000-000000000005'::uuid, 'b1100001-0000-4000-8000-000000000001'::uuid, 'street', 'street', 'VARCHAR', 'VARCHAR', 'varchar', 0),
  ('b1550002-0000-4000-8000-000000000002'::uuid, 'b1400005-0000-4000-8000-000000000005'::uuid, 'b1100001-0000-4000-8000-000000000001'::uuid, 'city', 'city', 'VARCHAR', 'VARCHAR', 'varchar', 1),
  ('b1550003-0000-4000-8000-000000000003'::uuid, 'b1400005-0000-4000-8000-000000000005'::uuid, 'b1100001-0000-4000-8000-000000000001'::uuid, 'latitude', 'latitude', 'DOUBLE', 'DOUBLE', 'double', 2),
  ('b1550004-0000-4000-8000-000000000004'::uuid, 'b1400005-0000-4000-8000-000000000005'::uuid, 'b1100001-0000-4000-8000-000000000001'::uuid, 'longitude', 'longitude', 'DOUBLE', 'DOUBLE', 'double', 3),
  ('b1550005-0000-4000-8000-000000000005'::uuid, 'b1400005-0000-4000-8000-000000000005'::uuid, 'b1100001-0000-4000-8000-000000000001'::uuid, 'location_match', 'location_match', 'VARCHAR', 'VARCHAR', 'varchar', 4),
  ('b1560001-0000-4000-8000-000000000001'::uuid, 'b1400006-0000-4000-8000-000000000006'::uuid, 'b1100001-0000-4000-8000-000000000001'::uuid, 'street', 'street', 'VARCHAR', 'VARCHAR', 'varchar', 0),
  ('b1560002-0000-4000-8000-000000000002'::uuid, 'b1400006-0000-4000-8000-000000000006'::uuid, 'b1100001-0000-4000-8000-000000000001'::uuid, 'city', 'city', 'VARCHAR', 'VARCHAR', 'varchar', 1),
  ('b1560003-0000-4000-8000-000000000003'::uuid, 'b1400006-0000-4000-8000-000000000006'::uuid, 'b1100001-0000-4000-8000-000000000001'::uuid, 'latitude', 'latitude', 'DOUBLE', 'DOUBLE', 'double', 2),
  ('b1560004-0000-4000-8000-000000000004'::uuid, 'b1400006-0000-4000-8000-000000000006'::uuid, 'b1100001-0000-4000-8000-000000000001'::uuid, 'longitude', 'longitude', 'DOUBLE', 'DOUBLE', 'double', 3),
  ('b1560005-0000-4000-8000-000000000005'::uuid, 'b1400006-0000-4000-8000-000000000006'::uuid, 'b1100001-0000-4000-8000-000000000001'::uuid, 'location_match', 'location_match', 'VARCHAR', 'VARCHAR', 'varchar', 4)
on conflict (id) do nothing;

insert into public.datasets__geocoding_bindings (id, workspace_id, dataset_id, address_column_ids, country_code, language, latitude_column_id, longitude_column_id, match_column_id, consented_by, consented_at)
values
  (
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
  ),
  (
    'b1600003-0000-4000-8000-000000000003'::uuid,
    'b1100001-0000-4000-8000-000000000001'::uuid,
    'b1400003-0000-4000-8000-000000000003'::uuid,
    array['b1530001-0000-4000-8000-000000000001', 'b1530002-0000-4000-8000-000000000002']::uuid[],
    'gb',
    'en',
    'b1530003-0000-4000-8000-000000000003'::uuid,
    'b1530004-0000-4000-8000-000000000004'::uuid,
    'b1530005-0000-4000-8000-000000000005'::uuid,
    'b1000001-0000-4000-8000-000000000001'::uuid,
    now()
  ),
  (
    'b1600004-0000-4000-8000-000000000004'::uuid,
    'b1100001-0000-4000-8000-000000000001'::uuid,
    'b1400004-0000-4000-8000-000000000004'::uuid,
    array['b1540001-0000-4000-8000-000000000001', 'b1540002-0000-4000-8000-000000000002']::uuid[],
    'gb',
    'en',
    'b1540003-0000-4000-8000-000000000003'::uuid,
    'b1540004-0000-4000-8000-000000000004'::uuid,
    'b1540005-0000-4000-8000-000000000005'::uuid,
    'b1000001-0000-4000-8000-000000000001'::uuid,
    now()
  ),
  (
    'b1600005-0000-4000-8000-000000000005'::uuid,
    'b1100001-0000-4000-8000-000000000001'::uuid,
    'b1400005-0000-4000-8000-000000000005'::uuid,
    array['b1550001-0000-4000-8000-000000000001', 'b1550002-0000-4000-8000-000000000002']::uuid[],
    'gb',
    'en',
    'b1550003-0000-4000-8000-000000000003'::uuid,
    'b1550004-0000-4000-8000-000000000004'::uuid,
    'b1550005-0000-4000-8000-000000000005'::uuid,
    'b1000001-0000-4000-8000-000000000001'::uuid,
    now()
  ),
  (
    'b1600006-0000-4000-8000-000000000006'::uuid,
    'b1100001-0000-4000-8000-000000000001'::uuid,
    'b1400006-0000-4000-8000-000000000006'::uuid,
    array['b1560001-0000-4000-8000-000000000001', 'b1560002-0000-4000-8000-000000000002']::uuid[],
    'gb',
    'en',
    'b1560003-0000-4000-8000-000000000003'::uuid,
    'b1560004-0000-4000-8000-000000000004'::uuid,
    'b1560005-0000-4000-8000-000000000005'::uuid,
    'b1000001-0000-4000-8000-000000000001'::uuid,
    now()
  );

insert into public.datasets__geocoded_addresses (id, workspace_id, dataset_id, address_key, address_text, status, latitude, longitude, precision, matched_level, matched_label, confidence, source)
values
  ('b1700001-0000-4000-8000-000000000001'::uuid, 'b1100001-0000-4000-8000-000000000001'::uuid, 'b1400001-0000-4000-8000-000000000001'::uuid, '221b baker street, london', '221B Baker Street, London', 'found', 51.5238, -0.1586, 'address', 0, 'Baker Street', 0.92, 'provider'),
  ('b1700002-0000-4000-8000-000000000002'::uuid, 'b1100001-0000-4000-8000-000000000001'::uuid, 'b1400001-0000-4000-8000-000000000001'::uuid, 'nowhere lane, london', 'Nowhere Lane, London', 'not_found', null, null, null, null, null, null, 'provider'),
  ('b1700004-0000-4000-8000-000000000004'::uuid, 'b1100001-0000-4000-8000-000000000001'::uuid, 'b1400003-0000-4000-8000-000000000003'::uuid, '10 downing street, london', '10 Downing Street, London', 'found', 51.5034, -0.1276, 'address', 0, 'Downing Street', 0.99, 'provider'),
  ('b1700005-0000-4000-8000-000000000005'::uuid, 'b1100001-0000-4000-8000-000000000001'::uuid, 'b1400004-0000-4000-8000-000000000004'::uuid, 'buckingham palace, london', 'Buckingham Palace, London', 'found', 51.5014, -0.1419, 'address', 0, 'Buckingham Palace', 0.98, 'provider'),
  ('b1700006-0000-4000-8000-000000000006'::uuid, 'b1100001-0000-4000-8000-000000000001'::uuid, 'b1400005-0000-4000-8000-000000000005'::uuid, 'synth-key-admin-1', 'Synth Address Admin 1', 'found', 12.34, 56.78, 'address', 0, 'Synth Admin 1', 0.91, 'provider'),
  ('b1700007-0000-4000-8000-000000000007'::uuid, 'b1100001-0000-4000-8000-000000000001'::uuid, 'b1400006-0000-4000-8000-000000000006'::uuid, 'synth-key-direct-1', 'Synth Address Direct 1', 'found', 23.45, 67.89, 'address', 0, 'Synth Direct 1', 0.93, 'provider');

select plan (122);

-- Reading unrestricted dataset.

-- 1.
select is (
  pg_temp.query_as ('b1000001-0000-4000-8000-000000000001'::uuid, $$select count(*) from public.datasets__geocoded_addresses where dataset_id = 'b1400001-0000-4000-8000-000000000001'::uuid$$),
  '2',
  'the dataset owner reads its found locations'
);

-- 2.
select is (
  pg_temp.query_as ('b1000001-0000-4000-8000-000000000001'::uuid, $$select count(*) from public.datasets__geocoding_bindings where dataset_id = 'b1400001-0000-4000-8000-000000000001'::uuid$$),
  '1',
  'the dataset owner reads its location settings'
);

-- 3.
select is (
  pg_temp.query_as ('b1000005-0000-4000-8000-000000000005'::uuid, $$select count(*) from public.datasets__geocoded_addresses where dataset_id = 'b1400001-0000-4000-8000-000000000001'::uuid$$),
  '2',
  'an explicitly shared editor reads the dataset''s found locations'
);

-- 4.
select is (
  pg_temp.query_as ('b1000005-0000-4000-8000-000000000005'::uuid, $$select count(*) from public.datasets__geocoding_bindings where dataset_id = 'b1400001-0000-4000-8000-000000000001'::uuid$$),
  '1',
  'an explicitly shared editor reads the dataset''s location settings'
);

-- 5.
select is (
  pg_temp.query_as ('b1000002-0000-4000-8000-000000000002'::uuid, $$select count(*) from public.datasets__geocoded_addresses where dataset_id = 'b1400001-0000-4000-8000-000000000001'::uuid$$),
  '2',
  'a workspace-wide viewer reads an unrestricted dataset''s found locations'
);

-- 6.
select is (
  pg_temp.query_as ('b1000002-0000-4000-8000-000000000002'::uuid, $$select count(*) from public.datasets__geocoding_bindings where dataset_id = 'b1400001-0000-4000-8000-000000000001'::uuid$$),
  '1',
  'a workspace-wide viewer reads an unrestricted dataset''s location settings'
);

-- 7.
select is (
  pg_temp.query_as ('b1000004-0000-4000-8000-000000000004'::uuid, $$select count(*) from public.datasets__geocoded_addresses$$),
  '0',
  'an unshared workspace-wide editor sees no found locations on another member''s datasets'
);

-- 8.
select is (
  pg_temp.query_as ('b1000004-0000-4000-8000-000000000004'::uuid, $$select count(*) from public.datasets__geocoding_bindings$$),
  '0',
  'an unshared workspace-wide editor sees no location settings on another member''s datasets'
);

-- 9.
select is (
  pg_temp.query_as ('b1000003-0000-4000-8000-000000000003'::uuid, $$select count(*) from public.datasets__geocoded_addresses$$),
  '0',
  'an outsider sees none of the workspace''s found locations'
);

-- 10.
select is (
  pg_temp.query_as ('b1000003-0000-4000-8000-000000000003'::uuid, $$select count(*) from public.datasets__geocoding_bindings$$),
  '0',
  'an outsider sees none of the workspace''s location settings'
);

-- Reading private-to-owner and restricted shared datasets.

-- 11.
select is (
  pg_temp.query_as ('b1000001-0000-4000-8000-000000000001'::uuid, $$select count(*) from public.datasets__geocoded_addresses where dataset_id = 'b1400003-0000-4000-8000-000000000003'::uuid$$),
  '1',
  'the dataset owner reads found locations on a private-to-owner dataset'
);

-- 12.
select is (
  pg_temp.query_as ('b1000001-0000-4000-8000-000000000001'::uuid, $$select count(*) from public.datasets__geocoding_bindings where dataset_id = 'b1400003-0000-4000-8000-000000000003'::uuid$$),
  '1',
  'the dataset owner reads location settings on a private-to-owner dataset'
);

-- 13.
select is (
  pg_temp.query_as ('b1000000-0000-4000-8000-000000000000'::uuid, $$select count(*) from public.datasets__geocoded_addresses where dataset_id = 'b1400003-0000-4000-8000-000000000003'::uuid$$),
  '0',
  'a workspace owner and settings admin sees no found locations on a private-to-owner dataset'
);

-- 14.
select is (
  pg_temp.query_as ('b1000000-0000-4000-8000-000000000000'::uuid, $$select count(*) from public.datasets__geocoding_bindings where dataset_id = 'b1400003-0000-4000-8000-000000000003'::uuid$$),
  '0',
  'a workspace owner and settings admin sees no location settings on a private-to-owner dataset'
);

-- 15.
select is (
  pg_temp.query_as ('b1000002-0000-4000-8000-000000000002'::uuid, $$select count(*) from public.datasets__geocoded_addresses where dataset_id = 'b1400003-0000-4000-8000-000000000003'::uuid$$),
  '0',
  'a global viewer sees no found locations on a private-to-owner dataset'
);

-- 16.
select is (
  pg_temp.query_as ('b1000002-0000-4000-8000-000000000002'::uuid, $$select count(*) from public.datasets__geocoding_bindings where dataset_id = 'b1400003-0000-4000-8000-000000000003'::uuid$$),
  '0',
  'a global viewer sees no location settings on a private-to-owner dataset'
);

-- 17.
select is (
  pg_temp.query_as ('b1000000-0000-4000-8000-000000000000'::uuid, $$select count(*) from public.datasets__geocoded_addresses where dataset_id = 'b1400004-0000-4000-8000-000000000004'::uuid$$),
  '1',
  'a settings admin reads found locations on a restricted shared dataset'
);

-- 18.
select is (
  pg_temp.query_as ('b1000000-0000-4000-8000-000000000000'::uuid, $$select count(*) from public.datasets__geocoding_bindings where dataset_id = 'b1400004-0000-4000-8000-000000000004'::uuid$$),
  '1',
  'a settings admin reads location settings on a restricted shared dataset'
);

-- 19.
select is (
  pg_temp.query_as ('b1000005-0000-4000-8000-000000000005'::uuid, $$select count(*) from public.datasets__geocoded_addresses where dataset_id = 'b1400004-0000-4000-8000-000000000004'::uuid$$),
  '1',
  'an explicitly shared user reads found locations on a restricted dataset'
);

-- 20.
select is (
  pg_temp.query_as ('b1000005-0000-4000-8000-000000000005'::uuid, $$select count(*) from public.datasets__geocoding_bindings where dataset_id = 'b1400004-0000-4000-8000-000000000004'::uuid$$),
  '1',
  'an explicitly shared user reads location settings on a restricted dataset'
);

-- 21.
select is (
  pg_temp.query_as ('b1000002-0000-4000-8000-000000000002'::uuid, $$select count(*) from public.datasets__geocoded_addresses where dataset_id = 'b1400004-0000-4000-8000-000000000004'::uuid$$),
  '0',
  'an unshared global viewer sees no found locations on a restricted shared dataset'
);

-- 22.
select is (
  pg_temp.query_as ('b1000002-0000-4000-8000-000000000002'::uuid, $$select count(*) from public.datasets__geocoding_bindings where dataset_id = 'b1400004-0000-4000-8000-000000000004'::uuid$$),
  '0',
  'an unshared global viewer sees no location settings on a restricted shared dataset'
);

-- Zero-membership and formerly authorized removed-membership reads.

-- 23.
select is (
  pg_temp.query_as ('b1000006-0000-4000-8000-000000000006'::uuid, $$select count(*) from public.datasets__geocoding_bindings where dataset_id = 'b1400001-0000-4000-8000-000000000001'::uuid$$),
  '0',
  'a user with zero workspace memberships sees no location settings on an existing dataset without error'
);

-- 24.
select is (
  pg_temp.query_as ('b1000006-0000-4000-8000-000000000006'::uuid, $$select count(*) from public.datasets__geocoding_bindings where dataset_id = 'b1499999-0000-4000-8000-000000000099'::uuid$$),
  '0',
  'a user with zero workspace memberships sees no location settings on a missing dataset without error'
);

-- 25.
select is (
  pg_temp.query_as ('b1000006-0000-4000-8000-000000000006'::uuid, $$select count(*) from public.datasets__geocoded_addresses where dataset_id = 'b1400001-0000-4000-8000-000000000001'::uuid$$),
  '0',
  'a user with zero workspace memberships sees no found locations on an existing dataset without error'
);

-- 26.
select is (
  pg_temp.query_as ('b1000006-0000-4000-8000-000000000006'::uuid, $$select count(*) from public.datasets__geocoded_addresses where dataset_id = 'b1499999-0000-4000-8000-000000000099'::uuid$$),
  '0',
  'a user with zero workspace memberships sees no found locations on a missing dataset without error'
);

-- 27.
select is (
  pg_temp.query_as ('b1000007-0000-4000-8000-000000000007'::uuid, $$select count(*) from public.datasets__geocoding_bindings where dataset_id = 'b1400001-0000-4000-8000-000000000001'::uuid$$),
  '1',
  'a workspace member with a share reads location settings before membership removal'
);

-- 28.
select is (
  pg_temp.query_as ('b1000007-0000-4000-8000-000000000007'::uuid, $$select count(*) from public.datasets__geocoded_addresses where dataset_id = 'b1400001-0000-4000-8000-000000000001'::uuid$$),
  '2',
  'a workspace member with a share reads found locations before membership removal'
);

delete from public.workspace_memberships
where user_id = 'b1000007-0000-4000-8000-000000000007'::uuid;

-- 29.
select is (
  pg_temp.query_as ('b1000007-0000-4000-8000-000000000007'::uuid, $$select count(*) from public.datasets__geocoding_bindings where dataset_id = 'b1400001-0000-4000-8000-000000000001'::uuid$$),
  '0',
  'a formerly authorized user sees no location settings on an existing dataset after membership removal'
);

-- 30.
select is (
  pg_temp.query_as ('b1000007-0000-4000-8000-000000000007'::uuid, $$select count(*) from public.datasets__geocoding_bindings where dataset_id = 'b1499999-0000-4000-8000-000000000099'::uuid$$),
  '0',
  'a formerly authorized user sees no location settings on a missing dataset after membership removal'
);

-- 31.
select is (
  pg_temp.query_as ('b1000007-0000-4000-8000-000000000007'::uuid, $$select count(*) from public.datasets__geocoded_addresses where dataset_id = 'b1400001-0000-4000-8000-000000000001'::uuid$$),
  '0',
  'a formerly authorized user sees no found locations on an existing dataset after membership removal'
);

-- 32.
select is (
  pg_temp.query_as ('b1000007-0000-4000-8000-000000000007'::uuid, $$select count(*) from public.datasets__geocoded_addresses where dataset_id = 'b1499999-0000-4000-8000-000000000099'::uuid$$),
  '0',
  'a formerly authorized user sees no found locations on a missing dataset after membership removal'
);

-- Direct writes.

-- 33.
select is (
  pg_temp.error_as (
    'b1000001-0000-4000-8000-000000000001'::uuid,
    $$insert into public.datasets__geocoded_addresses (workspace_id, dataset_id, address_key, address_text, status, source) values ('b1100001-0000-4000-8000-000000000001'::uuid, 'b1400001-0000-4000-8000-000000000001'::uuid, 'tower of london, london', 'Tower of London, London', 'not_found', 'provider')$$
  ),
  '42501',
  'the dataset owner cannot insert a found location directly'
);

-- 34.
select is (
  pg_temp.error_as (
    'b1000001-0000-4000-8000-000000000001'::uuid,
    $$update public.datasets__geocoded_addresses set matched_label = 'Tampered'$$
  ),
  '42501',
  'the dataset owner cannot update a found location directly'
);

-- 35.
select is (
  pg_temp.error_as (
    'b1000001-0000-4000-8000-000000000001'::uuid,
    $$delete from public.datasets__geocoded_addresses$$
  ),
  '42501',
  'the dataset owner cannot delete a found location directly'
);

-- 36.
select is (
  pg_temp.error_as (
    'b1000002-0000-4000-8000-000000000002'::uuid,
    $$insert into public.datasets__geocoded_addresses (workspace_id, dataset_id, address_key, address_text, status, source) values ('b1100001-0000-4000-8000-000000000001'::uuid, 'b1400001-0000-4000-8000-000000000001'::uuid, 'tower of london, london', 'Tower of London, London', 'not_found', 'provider')$$
  ),
  '42501',
  'a viewer cannot insert a found location directly'
);

-- 37.
select is (
  pg_temp.error_as (
    'b1000002-0000-4000-8000-000000000002'::uuid,
    $$update public.datasets__geocoded_addresses set matched_label = 'Tampered'$$
  ),
  '42501',
  'a viewer cannot update a found location directly'
);

-- 38.
select is (
  pg_temp.error_as (
    'b1000002-0000-4000-8000-000000000002'::uuid,
    $$delete from public.datasets__geocoded_addresses$$
  ),
  '42501',
  'a viewer cannot delete a found location directly'
);

-- 39.
select is (
  pg_temp.error_as (
    'b1000001-0000-4000-8000-000000000001'::uuid,
    $$insert into public.datasets__geocoding_bindings (workspace_id, dataset_id, address_column_ids, country_code, language, latitude_column_id, longitude_column_id, match_column_id, consented_by, consented_at) values ('b1100001-0000-4000-8000-000000000001'::uuid, 'b1400002-0000-4000-8000-000000000002'::uuid, array['b1520001-0000-4000-8000-000000000001']::uuid[], 'gb', 'en', 'b1520003-0000-4000-8000-000000000003'::uuid, 'b1520004-0000-4000-8000-000000000004'::uuid, 'b1520005-0000-4000-8000-000000000005'::uuid, 'b1000001-0000-4000-8000-000000000001'::uuid, now())$$
  ),
  '42501',
  'the dataset owner cannot insert location settings directly'
);

-- 40.
select is (
  pg_temp.error_as (
    'b1000001-0000-4000-8000-000000000001'::uuid,
    $$update public.datasets__geocoding_bindings set language = 'fr'$$
  ),
  '42501',
  'the dataset owner cannot update location settings directly'
);

-- 41.
select is (
  pg_temp.error_as (
    'b1000001-0000-4000-8000-000000000001'::uuid,
    $$delete from public.datasets__geocoding_bindings$$
  ),
  '42501',
  'the dataset owner cannot delete location settings directly'
);

-- 42.
select is (
  pg_temp.error_as (
    'b1000002-0000-4000-8000-000000000002'::uuid,
    $$insert into public.datasets__geocoding_bindings (workspace_id, dataset_id, address_column_ids, country_code, language, latitude_column_id, longitude_column_id, match_column_id, consented_by, consented_at) values ('b1100001-0000-4000-8000-000000000001'::uuid, 'b1400002-0000-4000-8000-000000000002'::uuid, array['b1520001-0000-4000-8000-000000000001']::uuid[], 'gb', 'en', 'b1520003-0000-4000-8000-000000000003'::uuid, 'b1520004-0000-4000-8000-000000000004'::uuid, 'b1520005-0000-4000-8000-000000000005'::uuid, 'b1000002-0000-4000-8000-000000000002'::uuid, now())$$
  ),
  '42501',
  'a viewer cannot insert location settings directly'
);

-- 43.
select is (
  pg_temp.error_as (
    'b1000002-0000-4000-8000-000000000002'::uuid,
    $$update public.datasets__geocoding_bindings set language = 'fr'$$
  ),
  '42501',
  'a viewer cannot update location settings directly'
);

-- 44.
select is (
  pg_temp.error_as (
    'b1000002-0000-4000-8000-000000000002'::uuid,
    $$delete from public.datasets__geocoding_bindings$$
  ),
  '42501',
  'a viewer cannot delete location settings directly'
);

-- Found locations constraints and foreign keys.

-- 45.
select throws_ok (
  $$insert into public.datasets__geocoded_addresses (workspace_id, dataset_id, address_key, address_text, status, source) values ('b1100001-0000-4000-8000-000000000001'::uuid, 'b1400001-0000-4000-8000-000000000001'::uuid, '', 'Tower of London, London', 'not_found', 'provider')$$,
  '23514',
  null,
  'a blank address key is refused'
);

-- 46.
select throws_ok (
  $$insert into public.datasets__geocoded_addresses (workspace_id, dataset_id, address_key, address_text, status, source) values ('b1100001-0000-4000-8000-000000000001'::uuid, 'b1400001-0000-4000-8000-000000000001'::uuid, 'tower of london, london', '', 'not_found', 'provider')$$,
  '23514',
  null,
  'a blank address text is refused'
);

-- 47.
select throws_ok (
  $$insert into public.datasets__geocoded_addresses (workspace_id, dataset_id, address_key, address_text, status, source) values ('b1100001-0000-4000-8000-000000000001'::uuid, 'b1400001-0000-4000-8000-000000000001'::uuid, 'tower of london, london', 'Tower of London, London', 'found', 'provider')$$,
  '23514',
  null,
  'a found location needs coordinates'
);

-- 48.
select throws_ok (
  $$insert into public.datasets__geocoded_addresses (workspace_id, dataset_id, address_key, address_text, status, latitude, longitude, source) values ('b1100001-0000-4000-8000-000000000001'::uuid, 'b1400001-0000-4000-8000-000000000001'::uuid, 'tower of london, london', 'Tower of London, London', 'not_found', 51.5081, -0.0759, 'provider')$$,
  '23514',
  null,
  'an address that was not found has no coordinates'
);

-- 49.
select throws_ok (
  $$insert into public.datasets__geocoded_addresses (workspace_id, dataset_id, address_key, address_text, status, latitude, longitude, precision, source) values ('b1100001-0000-4000-8000-000000000001'::uuid, 'b1400001-0000-4000-8000-000000000001'::uuid, 'tower of london, london', 'Tower of London, London', 'found', 51.5081, -0.0759, 'address', 'manual')$$,
  '23514',
  null,
  'a location placed by hand has no precision'
);

-- 50.
select throws_ok (
  $$insert into public.datasets__geocoded_addresses (workspace_id, dataset_id, address_key, address_text, status, source) values ('b1100001-0000-4000-8000-000000000001'::uuid, 'b1400001-0000-4000-8000-000000000001'::uuid, 'tower of london, london', 'Tower of London, London', 'not_found', 'manual')$$,
  '23514',
  null,
  'a location placed by hand must be found'
);

-- 51.
select throws_ok (
  $$insert into public.datasets__geocoded_addresses (workspace_id, dataset_id, address_key, address_text, status, latitude, longitude, source) values ('b1100001-0000-4000-8000-000000000001'::uuid, 'b1400001-0000-4000-8000-000000000001'::uuid, 'tower of london, london', 'Tower of London, London', 'found', 91, -0.0759, 'provider')$$,
  '23514',
  null,
  'a latitude above 90 is refused'
);

-- 52.
select throws_ok (
  $$insert into public.datasets__geocoded_addresses (workspace_id, dataset_id, address_key, address_text, status, latitude, longitude, source) values ('b1100001-0000-4000-8000-000000000001'::uuid, 'b1400001-0000-4000-8000-000000000001'::uuid, 'tower of london, london', 'Tower of London, London', 'found', 51.5081, -181, 'provider')$$,
  '23514',
  null,
  'a longitude below -180 is refused'
);

-- 53.
select throws_ok (
  $$insert into public.datasets__geocoded_addresses (workspace_id, dataset_id, address_key, address_text, status, latitude, longitude, matched_level, source) values ('b1100001-0000-4000-8000-000000000001'::uuid, 'b1400001-0000-4000-8000-000000000001'::uuid, 'tower of london, london', 'Tower of London, London', 'found', 51.5081, -0.0759, 3, 'provider')$$,
  '23514',
  null,
  'a matched level outside 0 to 2 is refused'
);

-- 54.
select throws_ok (
  $$insert into public.datasets__geocoded_addresses (workspace_id, dataset_id, address_key, address_text, status, latitude, longitude, confidence, source) values ('b1100001-0000-4000-8000-000000000001'::uuid, 'b1400001-0000-4000-8000-000000000001'::uuid, 'tower of london, london', 'Tower of London, London', 'found', 51.5081, -0.0759, 1.1, 'provider')$$,
  '23514',
  null,
  'a confidence outside 0 to 1 is refused'
);

-- 55.
select throws_ok (
  $$insert into public.datasets__geocoded_addresses (workspace_id, dataset_id, address_key, address_text, status, source) values ('b1100001-0000-4000-8000-000000000001'::uuid, 'b1400001-0000-4000-8000-000000000001'::uuid, '221b baker street, london', '221B Baker Street, London', 'not_found', 'provider')$$,
  '23505',
  null,
  'one dataset has one found location per address key'
);

-- 56.
select throws_ok (
  $$insert into public.datasets__geocoded_addresses (workspace_id, dataset_id, address_key, address_text, status, source) values ('b1100002-0000-4000-8000-000000000002'::uuid, 'b1400001-0000-4000-8000-000000000001'::uuid, 'tower of london, london', 'Tower of London, London', 'not_found', 'provider')$$,
  '23503',
  null,
  'a found location must belong to its dataset''s workspace'
);

-- 57.
select lives_ok (
  $$insert into public.datasets__geocoded_addresses (workspace_id, dataset_id, address_key, address_text, status, latitude, longitude, matched_label, source) values ('b1100001-0000-4000-8000-000000000001'::uuid, 'b1400001-0000-4000-8000-000000000001'::uuid, 'big ben, london', 'Big Ben, London', 'found', 51.5007, -0.1246, 'Big Ben', 'manual')$$,
  'a valid location placed by hand is accepted'
);

-- 58.
select throws_ok (
  $$insert into public.datasets__geocoded_addresses (workspace_id, dataset_id, address_key, address_text, status, source) values ('b1100001-0000-4000-8000-000000000001'::uuid, 'b1400001-0000-4000-8000-000000000001'::uuid, '   ', 'Synth Place 1', 'not_found', 'provider')$$,
  '23514',
  null,
  'a spaces-only address key is refused'
);

-- 59.
select throws_ok (
  $$insert into public.datasets__geocoded_addresses (workspace_id, dataset_id, address_key, address_text, status, source) values ('b1100001-0000-4000-8000-000000000001'::uuid, 'b1400001-0000-4000-8000-000000000001'::uuid, E'\t\n\r', 'Synth Place 2', 'not_found', 'provider')$$,
  '23514',
  null,
  'a control-whitespace-only address key is refused'
);

-- 60.
select throws_ok (
  $$insert into public.datasets__geocoded_addresses (workspace_id, dataset_id, address_key, address_text, status, source) values ('b1100001-0000-4000-8000-000000000001'::uuid, 'b1400001-0000-4000-8000-000000000001'::uuid, 'synth-key-ws-1', '   ', 'not_found', 'provider')$$,
  '23514',
  null,
  'a spaces-only address text is refused'
);

-- 61.
select throws_ok (
  $$insert into public.datasets__geocoded_addresses (workspace_id, dataset_id, address_key, address_text, status, source) values ('b1100001-0000-4000-8000-000000000001'::uuid, 'b1400001-0000-4000-8000-000000000001'::uuid, 'synth-key-ws-2', E'\t\n\r', 'not_found', 'provider')$$,
  '23514',
  null,
  'a control-whitespace-only address text is refused'
);

-- 62.
select lives_ok (
  $$insert into public.datasets__geocoded_addresses (workspace_id, dataset_id, address_key, address_text, status, source) values ('b1100001-0000-4000-8000-000000000001'::uuid, 'b1400001-0000-4000-8000-000000000001'::uuid, repeat('a', 2000), 'Synth Max Key', 'not_found', 'provider')$$,
  'a 2000-byte address key is accepted'
);

-- 63.
select throws_ok (
  $$insert into public.datasets__geocoded_addresses (workspace_id, dataset_id, address_key, address_text, status, source) values ('b1100001-0000-4000-8000-000000000001'::uuid, 'b1400001-0000-4000-8000-000000000001'::uuid, repeat('a', 2001), 'Synth Overlong ASCII Key', 'not_found', 'provider')$$,
  '23514',
  null,
  'a 2001-byte ASCII address key is refused'
);

-- 64.
select throws_ok (
  $$insert into public.datasets__geocoded_addresses (workspace_id, dataset_id, address_key, address_text, status, source) values ('b1100001-0000-4000-8000-000000000001'::uuid, 'b1400001-0000-4000-8000-000000000001'::uuid, repeat('é', 1001), 'Synth Overlong Multibyte Key', 'not_found', 'provider')$$,
  '23514',
  null,
  'a multibyte address key over 2000 bytes is refused'
);

-- Location settings constraints, composite foreign keys, and reparenting.

-- 65.
select throws_ok (
  $$insert into public.datasets__geocoding_bindings (workspace_id, dataset_id, address_column_ids, country_code, language, latitude_column_id, longitude_column_id, match_column_id, consented_by, consented_at) values ('b1100001-0000-4000-8000-000000000001'::uuid, 'b1400002-0000-4000-8000-000000000002'::uuid, array(select gen_random_uuid() from generate_series(1, 7)), 'gb', 'en', 'b1520003-0000-4000-8000-000000000003'::uuid, 'b1520004-0000-4000-8000-000000000004'::uuid, 'b1520005-0000-4000-8000-000000000005'::uuid, 'b1000001-0000-4000-8000-000000000001'::uuid, now())$$,
  '23514',
  null,
  'location settings use at most six address columns'
);

-- 66.
select throws_ok (
  $$insert into public.datasets__geocoding_bindings (workspace_id, dataset_id, address_column_ids, country_code, language, latitude_column_id, longitude_column_id, match_column_id, consented_by, consented_at) values ('b1100001-0000-4000-8000-000000000001'::uuid, 'b1400002-0000-4000-8000-000000000002'::uuid, '{}'::uuid[], 'gb', 'en', 'b1520003-0000-4000-8000-000000000003'::uuid, 'b1520004-0000-4000-8000-000000000004'::uuid, 'b1520005-0000-4000-8000-000000000005'::uuid, 'b1000001-0000-4000-8000-000000000001'::uuid, now())$$,
  '23514',
  null,
  'location settings require at least one address column'
);

-- 67.
select throws_ok (
  $$insert into public.datasets__geocoding_bindings (workspace_id, dataset_id, address_column_ids, country_code, language, latitude_column_id, longitude_column_id, match_column_id, consented_by, consented_at) values ('b1100001-0000-4000-8000-000000000001'::uuid, 'b1400002-0000-4000-8000-000000000002'::uuid, array[array['b1520001-0000-4000-8000-000000000001'::uuid]], 'gb', 'en', 'b1520003-0000-4000-8000-000000000003'::uuid, 'b1520004-0000-4000-8000-000000000004'::uuid, 'b1520005-0000-4000-8000-000000000005'::uuid, 'b1000001-0000-4000-8000-000000000001'::uuid, now())$$,
  '23514',
  null,
  'location settings refuse multidimensional address_column_ids arrays'
);

-- 68.
select throws_ok (
  $$insert into public.datasets__geocoding_bindings (workspace_id, dataset_id, address_column_ids, country_code, language, latitude_column_id, longitude_column_id, match_column_id, consented_by, consented_at) values ('b1100001-0000-4000-8000-000000000001'::uuid, 'b1400002-0000-4000-8000-000000000002'::uuid, array[null::uuid], 'gb', 'en', 'b1520003-0000-4000-8000-000000000003'::uuid, 'b1520004-0000-4000-8000-000000000004'::uuid, 'b1520005-0000-4000-8000-000000000005'::uuid, 'b1000001-0000-4000-8000-000000000001'::uuid, now())$$,
  '23514',
  null,
  'location settings refuse null entries in address_column_ids'
);

-- 69.
select throws_ok (
  $$insert into public.datasets__geocoding_bindings (workspace_id, dataset_id, address_column_ids, country_code, language, latitude_column_id, longitude_column_id, match_column_id, consented_by, consented_at) values ('b1100001-0000-4000-8000-000000000001'::uuid, 'b1400002-0000-4000-8000-000000000002'::uuid, array['b1520001-0000-4000-8000-000000000001']::uuid[], 'gb', 'en', 'b1520003-0000-4000-8000-000000000003'::uuid, 'b1520003-0000-4000-8000-000000000003'::uuid, 'b1520005-0000-4000-8000-000000000005'::uuid, 'b1000001-0000-4000-8000-000000000001'::uuid, now())$$,
  '23514',
  null,
  'location settings require pairwise-distinct location columns'
);

-- 70.
select throws_ok (
  $$insert into public.datasets__geocoding_bindings (workspace_id, dataset_id, address_column_ids, country_code, language, latitude_column_id, longitude_column_id, match_column_id, consented_by, consented_at) values ('b1100001-0000-4000-8000-000000000001'::uuid, 'b1400002-0000-4000-8000-000000000002'::uuid, array['b1520001-0000-4000-8000-000000000001', 'b1520003-0000-4000-8000-000000000003']::uuid[], 'gb', 'en', 'b1520003-0000-4000-8000-000000000003'::uuid, 'b1520004-0000-4000-8000-000000000004'::uuid, 'b1520005-0000-4000-8000-000000000005'::uuid, 'b1000001-0000-4000-8000-000000000001'::uuid, now())$$,
  '23514',
  null,
  'location settings forbid reusing a location column as an address column'
);

-- 71.
select throws_ok (
  $$insert into public.datasets__geocoding_bindings (workspace_id, dataset_id, address_column_ids, country_code, language, latitude_column_id, longitude_column_id, match_column_id, consented_by, consented_at) values ('b1100001-0000-4000-8000-000000000001'::uuid, 'b1400002-0000-4000-8000-000000000002'::uuid, array['b1520001-0000-4000-8000-000000000001']::uuid[], 'GB', 'en', 'b1520003-0000-4000-8000-000000000003'::uuid, 'b1520004-0000-4000-8000-000000000004'::uuid, 'b1520005-0000-4000-8000-000000000005'::uuid, 'b1000001-0000-4000-8000-000000000001'::uuid, now())$$,
  '23514',
  null,
  'the country code is two lowercase letters'
);

-- 72.
select throws_ok (
  $$insert into public.datasets__geocoding_bindings (workspace_id, dataset_id, address_column_ids, country_code, language, latitude_column_id, longitude_column_id, match_column_id, consented_by, consented_at) values ('b1100001-0000-4000-8000-000000000001'::uuid, 'b1400002-0000-4000-8000-000000000002'::uuid, array['b1520001-0000-4000-8000-000000000001']::uuid[], 'gb', 'EN', 'b1520003-0000-4000-8000-000000000003'::uuid, 'b1520004-0000-4000-8000-000000000004'::uuid, 'b1520005-0000-4000-8000-000000000005'::uuid, 'b1000001-0000-4000-8000-000000000001'::uuid, now())$$,
  '23514',
  null,
  'the language code is two lowercase letters'
);

-- 73.
select throws_ok (
  $$insert into public.datasets__geocoding_bindings (workspace_id, dataset_id, address_column_ids, country_code, language, latitude_column_id, longitude_column_id, match_column_id, consented_by, consented_at) values ('b1100001-0000-4000-8000-000000000001'::uuid, 'b1400001-0000-4000-8000-000000000001'::uuid, array['b1500001-0000-4000-8000-000000000001']::uuid[], 'gb', 'en', 'b1500003-0000-4000-8000-000000000003'::uuid, 'b1500004-0000-4000-8000-000000000004'::uuid, 'b1500005-0000-4000-8000-000000000005'::uuid, 'b1000001-0000-4000-8000-000000000001'::uuid, now())$$,
  '23505',
  null,
  'one dataset has at most one location settings row'
);

-- 74.
select throws_ok (
  $$insert into public.datasets__geocoding_bindings (workspace_id, dataset_id, address_column_ids, country_code, language, latitude_column_id, longitude_column_id, match_column_id, consented_by, consented_at) values ('b1100002-0000-4000-8000-000000000002'::uuid, 'b1400002-0000-4000-8000-000000000002'::uuid, array['b1520001-0000-4000-8000-000000000001']::uuid[], 'gb', 'en', 'b1520003-0000-4000-8000-000000000003'::uuid, 'b1520004-0000-4000-8000-000000000004'::uuid, 'b1520005-0000-4000-8000-000000000005'::uuid, 'b1000001-0000-4000-8000-000000000001'::uuid, now())$$,
  '23503',
  null,
  'location settings must belong to their dataset''s workspace'
);

-- 75.
select throws_ok (
  $$insert into public.datasets__geocoding_bindings (workspace_id, dataset_id, address_column_ids, country_code, language, latitude_column_id, longitude_column_id, match_column_id, consented_by, consented_at) values ('b1100001-0000-4000-8000-000000000001'::uuid, 'b1400002-0000-4000-8000-000000000002'::uuid, array['b1520001-0000-4000-8000-000000000001']::uuid[], 'gb', 'en', 'b1599999-0000-4000-8000-000000000099'::uuid, 'b1520004-0000-4000-8000-000000000004'::uuid, 'b1520005-0000-4000-8000-000000000005'::uuid, 'b1000001-0000-4000-8000-000000000001'::uuid, now())$$,
  '23503',
  null,
  'location settings require existing location columns'
);

-- 76.
select throws_ok (
  $$insert into public.datasets__geocoding_bindings (workspace_id, dataset_id, address_column_ids, country_code, language, latitude_column_id, longitude_column_id, match_column_id, consented_by, consented_at) values ('b1100001-0000-4000-8000-000000000001'::uuid, 'b1400002-0000-4000-8000-000000000002'::uuid, array['b1520001-0000-4000-8000-000000000001']::uuid[], 'gb', 'en', 'b1500003-0000-4000-8000-000000000003'::uuid, 'b1520004-0000-4000-8000-000000000004'::uuid, 'b1520005-0000-4000-8000-000000000005'::uuid, 'b1000001-0000-4000-8000-000000000001'::uuid, now())$$,
  '23503',
  null,
  'location settings cannot reference a location column from another dataset'
);

-- Bound location column mutation guard.

-- 77.
select is (
  pg_temp.error_as (
    'b1000004-0000-4000-8000-000000000004'::uuid,
    $$update public.dataset_columns set name = 'hijacked' where id = 'b1500003-0000-4000-8000-000000000003'::uuid$$
  ),
  '42501:dataset_editor_required',
  'an unshared global editor cannot rename a bound location column'
);

-- 78.
select is (
  (select name from public.dataset_columns where id = 'b1500003-0000-4000-8000-000000000003'::uuid),
  'latitude',
  'a refused rename leaves the bound location column name unchanged'
);

-- 79.
select is (
  pg_temp.error_as (
    'b1000004-0000-4000-8000-000000000004'::uuid,
    $$update public.dataset_columns set workspace_id = 'b1100002-0000-4000-8000-000000000002'::uuid where id = 'b1500003-0000-4000-8000-000000000003'::uuid$$
  ),
  '42501:dataset_editor_required',
  'an unshared global editor cannot move a bound location column to another workspace'
);

-- 80.
select is (
  (select workspace_id from public.dataset_columns where id = 'b1500003-0000-4000-8000-000000000003'::uuid),
  'b1100001-0000-4000-8000-000000000001'::uuid,
  'a refused workspace change leaves the bound location column workspace unchanged'
);

-- 81.
select is (
  pg_temp.error_as (
    'b1000004-0000-4000-8000-000000000004'::uuid,
    $$update public.dataset_columns set dataset_id = 'b1400002-0000-4000-8000-000000000002'::uuid where id = 'b1500003-0000-4000-8000-000000000003'::uuid$$
  ),
  '42501:dataset_editor_required',
  'an unshared global editor cannot reparent a bound location column onto another dataset'
);

-- 82.
select is (
  pg_temp.error_as (
    'b1000008-0000-4000-8000-000000000008'::uuid,
    $$delete from public.dataset_columns where id = 'b1500003-0000-4000-8000-000000000003'::uuid$$
  ),
  '42501:dataset_editor_required',
  'an unshared data_sources admin cannot delete a bound location column on another owner''s dataset'
);

-- 83.
select is (
  (
    select count(*)::integer
    from public.dataset_columns
    where id in (
      'b1500003-0000-4000-8000-000000000003'::uuid,
      'b1500004-0000-4000-8000-000000000004'::uuid,
      'b1500005-0000-4000-8000-000000000005'::uuid
    )
  ),
  3,
  'the refused delete leaves all three bound location columns intact'
);

-- 84.
select is (
  (select count(*)::integer from public.datasets__geocoding_bindings where dataset_id = 'b1400001-0000-4000-8000-000000000001'::uuid),
  1,
  'the refused delete leaves the location settings intact'
);

-- 85.
select is (
  (select count(*)::integer from public.datasets__geocoded_addresses where dataset_id = 'b1400001-0000-4000-8000-000000000001'::uuid),
  4,
  'the refused delete leaves the dataset''s found locations intact'
);

-- 86.
select is (
  pg_temp.error_as (
    'b1000008-0000-4000-8000-000000000008'::uuid,
    $$update public.dataset_columns set name = 'hijacked' where id = 'b1500003-0000-4000-8000-000000000003'::uuid$$
  ),
  '42501:dataset_editor_required',
  'an unshared data_sources admin cannot rename a bound location column on another owner''s dataset'
);

-- 87.
select is (
  (select name from public.dataset_columns where id = 'b1500003-0000-4000-8000-000000000003'::uuid),
  'latitude',
  'the refused rename by an unshared data_sources admin leaves the column name unchanged'
);

-- 88.
select is (
  pg_temp.error_as (
    'b1000001-0000-4000-8000-000000000001'::uuid,
    $$update public.dataset_columns set name = 'my_lat' where id = 'b1500003-0000-4000-8000-000000000003'::uuid$$
  ),
  'no error',
  'the authorized dataset owner can rename a bound location column'
);

-- 89.
select is (
  (select name from public.dataset_columns where id = 'b1500003-0000-4000-8000-000000000003'::uuid),
  'my_lat',
  'the owner''s rename of a bound location column persists'
);

-- 90.
select is (
  pg_temp.error_as (
    'b1000001-0000-4000-8000-000000000001'::uuid,
    $$update public.dataset_columns set workspace_id = 'b1100002-0000-4000-8000-000000000002'::uuid where id = 'b1500003-0000-4000-8000-000000000003'::uuid$$
  ),
  '23514:location_column_identity_immutable',
  'the dataset owner cannot move a bound location column to another workspace'
);

-- 91.
select is (
  (select workspace_id from public.dataset_columns where id = 'b1500003-0000-4000-8000-000000000003'::uuid),
  'b1100001-0000-4000-8000-000000000001'::uuid,
  'a refused owner workspace change leaves the bound location column workspace unchanged'
);

-- 92.
select is (
  pg_temp.error_as (
    'b1000001-0000-4000-8000-000000000001'::uuid,
    $$update public.dataset_columns set dataset_id = 'b1400002-0000-4000-8000-000000000002'::uuid where id = 'b1500003-0000-4000-8000-000000000003'::uuid$$
  ),
  '23514:location_column_identity_immutable',
  'a dataset owner cannot reparent a bound location column onto another dataset'
);

-- 93.
select is (
  pg_temp.error_as (
    'b1000001-0000-4000-8000-000000000001'::uuid,
    $$update public.dataset_columns set id = gen_random_uuid() where id = 'b1500003-0000-4000-8000-000000000003'::uuid$$
  ),
  '23514:location_column_identity_immutable',
  'a dataset owner cannot change the id of a bound location column'
);

-- 94.
select is (
  pg_temp.query_as (
    'b1000000-0000-4000-8000-000000000000'::uuid,
    $$with updated as (update public.dataset_columns set name = 'hijacked' where id = 'b1530003-0000-4000-8000-000000000003'::uuid returning 1) select count(*) from updated$$
  ),
  '0',
  'a workspace owner and settings admin cannot update a bound location column on a private-to-owner dataset'
);

-- 95.
select is (
  pg_temp.query_as (
    'b1000000-0000-4000-8000-000000000000'::uuid,
    $$with deleted as (delete from public.dataset_columns where id = 'b1530003-0000-4000-8000-000000000003'::uuid returning 1) select count(*) from deleted$$
  ),
  '0',
  'a workspace owner and settings admin cannot delete a bound location column on a private-to-owner dataset'
);

-- 96.
select is (
  (
    select
      dc.name || '/' || (
        select count(*)::text
        from public.datasets__geocoding_bindings b
        where b.dataset_id = 'b1400003-0000-4000-8000-000000000003'::uuid
      )
    from public.dataset_columns dc
    where dc.id = 'b1530003-0000-4000-8000-000000000003'::uuid
  ),
  'latitude/1',
  'the private dataset''s bound location column and settings stay intact after settings admin write attempts'
);

-- 97.
select is (
  pg_temp.error_as (
    'b1000001-0000-4000-8000-000000000001'::uuid,
    $$update public.dataset_columns set name = 'notes_renamed' where id = 'b1500006-0000-4000-8000-000000000006'::uuid$$
  ),
  'no error',
  'a non-location column on a dataset with active settings can still be updated'
);

-- 98.
select is (
  pg_temp.error_as (
    'b1000001-0000-4000-8000-000000000001'::uuid,
    $$delete from public.dataset_columns where id = 'b1500006-0000-4000-8000-000000000006'::uuid$$
  ),
  'no error',
  'a non-location column on a dataset with active settings can still be deleted'
);

-- 99.
select is (
  (select count(*)::integer from public.datasets__geocoding_bindings where dataset_id = 'b1400001-0000-4000-8000-000000000001'::uuid),
  1,
  'deleting a non-location column leaves the location settings intact'
);

-- Removing a location column as owner or settings admin, direct binding
-- delete, and deleting datasets.

-- 100.
select is (
  pg_temp.error_as (
    'b1000001-0000-4000-8000-000000000001'::uuid,
    $$delete from public.dataset_columns where id = 'b1500003-0000-4000-8000-000000000003'::uuid$$
  ),
  'no error',
  'the authenticated dataset owner can remove a location column'
);

-- 101.
select is (
  (select count(*)::integer from public.datasets__geocoding_bindings where dataset_id = 'b1400001-0000-4000-8000-000000000001'::uuid),
  0,
  'removing a location column removes the location settings'
);

-- 102.
select is (
  (select array_agg(dc.name order by dc.column_idx) from public.dataset_columns dc where dc.dataset_id = 'b1400001-0000-4000-8000-000000000001'::uuid),
  array['street', 'city'],
  'the other two location columns go with the settings, and the stored columns stay'
);

-- 103.
select is (
  (select count(*)::integer from public.datasets__geocoded_addresses where dataset_id = 'b1400001-0000-4000-8000-000000000001'::uuid),
  0,
  'removing a location column also deletes that dataset''s found locations'
);

-- 104.
select is (
  (
    select count(*)::integer
    from public.datasets__geocoded_addresses
    where dataset_id in (
      'b1400003-0000-4000-8000-000000000003'::uuid,
      'b1400004-0000-4000-8000-000000000004'::uuid,
      'b1400005-0000-4000-8000-000000000005'::uuid,
      'b1400006-0000-4000-8000-000000000006'::uuid
    )
  ),
  4,
  'removing a location column preserves other datasets'' found locations'
);

-- 105.
select is (
  pg_temp.error_as (
    'b1000000-0000-4000-8000-000000000000'::uuid,
    $$delete from public.dataset_columns where id = 'b1550003-0000-4000-8000-000000000003'::uuid$$
  ),
  'no error',
  'a workspace owner and settings admin can remove a location column on a non-private dataset'
);

-- 106.
select is (
  (select count(*)::integer from public.datasets__geocoding_bindings where dataset_id = 'b1400005-0000-4000-8000-000000000005'::uuid),
  0,
  'workspace owner column removal cascades to the location settings'
);

-- 107.
select is (
  (select array_agg(dc.name order by dc.column_idx) from public.dataset_columns dc where dc.dataset_id = 'b1400005-0000-4000-8000-000000000005'::uuid),
  array['street', 'city'],
  'workspace owner column removal cleans up the other two location columns'
);

-- 108.
select is (
  (select count(*)::integer from public.datasets__geocoded_addresses where dataset_id = 'b1400005-0000-4000-8000-000000000005'::uuid),
  0,
  'workspace owner column removal cleans up the dataset''s found locations'
);

-- 109.
select lives_ok (
  $$delete from public.datasets__geocoding_bindings where dataset_id = 'b1400006-0000-4000-8000-000000000006'::uuid$$,
  'deleting location settings directly succeeds for the table owner'
);

-- 110.
select is (
  (select array_agg(dc.name order by dc.column_idx) from public.dataset_columns dc where dc.dataset_id = 'b1400006-0000-4000-8000-000000000006'::uuid),
  array['street', 'city'],
  'deleting location settings directly removes all three location columns'
);

-- 111.
select is (
  (select count(*)::integer from public.datasets__geocoded_addresses where dataset_id = 'b1400006-0000-4000-8000-000000000006'::uuid),
  0,
  'deleting location settings directly removes that dataset''s found locations'
);

-- 112.
select is (
  (
    select count(*)::integer
    from public.datasets__geocoded_addresses
    where dataset_id in (
      'b1400003-0000-4000-8000-000000000003'::uuid,
      'b1400004-0000-4000-8000-000000000004'::uuid
    )
  ),
  2,
  'deleting location settings directly preserves other datasets'' found locations'
);

insert into public.datasets__geocoded_addresses (workspace_id, dataset_id, address_key, address_text, status, source)
values ('b1100001-0000-4000-8000-000000000001'::uuid, 'b1400001-0000-4000-8000-000000000001'::uuid, 'synth-key-ds-del', 'Synth Dataset Delete', 'not_found', 'provider');

-- 113.
select lives_ok (
  $$delete from public.datasets where id = 'b1400001-0000-4000-8000-000000000001'::uuid$$,
  'a dataset with found locations can be deleted'
);

-- 114.
select is (
  (select count(*)::integer from public.datasets__geocoded_addresses where dataset_id = 'b1400001-0000-4000-8000-000000000001'::uuid),
  0,
  'deleting a dataset deletes its found locations'
);

-- 115.
select lives_ok (
  $$
  insert into public.datasets__geocoding_bindings (id, workspace_id, dataset_id, address_column_ids, country_code, language, latitude_column_id, longitude_column_id, match_column_id, consented_by, consented_at)
  values ('b1600002-0000-4000-8000-000000000002'::uuid, 'b1100001-0000-4000-8000-000000000001'::uuid, 'b1400002-0000-4000-8000-000000000002'::uuid, array['b1520001-0000-4000-8000-000000000001', 'b1520002-0000-4000-8000-000000000002']::uuid[], 'gb', 'en', 'b1520003-0000-4000-8000-000000000003'::uuid, 'b1520004-0000-4000-8000-000000000004'::uuid, 'b1520005-0000-4000-8000-000000000005'::uuid, 'b1000001-0000-4000-8000-000000000001'::uuid, now());
  insert into public.datasets__geocoded_addresses (id, workspace_id, dataset_id, address_key, address_text, status, latitude, longitude, precision, matched_level, matched_label, confidence, source)
  values ('b1700003-0000-4000-8000-000000000003'::uuid, 'b1100001-0000-4000-8000-000000000001'::uuid, 'b1400002-0000-4000-8000-000000000002'::uuid, 'trafalgar square, london', 'Trafalgar Square, London', 'found', 51.5080, -0.1281, 'address', 0, 'Trafalgar Square', 0.95, 'provider');
  $$,
  'a dataset can hold active location settings and found locations'
);

-- 116.
select is (
  pg_temp.error_as (
    'b1000001-0000-4000-8000-000000000001'::uuid,
    $$delete from public.datasets where id = 'b1400002-0000-4000-8000-000000000002'::uuid$$
  ),
  'no error',
  'deleting a dataset while its location settings are active succeeds cleanly'
);

-- 117.
select is (
  (select count(*)::integer from public.datasets__geocoding_bindings where dataset_id = 'b1400002-0000-4000-8000-000000000002'::uuid),
  0,
  'deleting a dataset with active settings removes the settings'
);

-- 118.
select is (
  (select count(*)::integer from public.dataset_columns where dataset_id = 'b1400002-0000-4000-8000-000000000002'::uuid),
  0,
  'deleting a dataset with active settings removes all its columns'
);

-- 119.
select is (
  (select count(*)::integer from public.datasets__geocoded_addresses where dataset_id = 'b1400002-0000-4000-8000-000000000002'::uuid),
  0,
  'deleting a dataset with active settings removes its found locations'
);

-- 120.
select ok (
  not has_function_privilege (
    'authenticated',
    'public.datasets__geocoding_bindings__delete_location_columns()',
    'execute'
  ),
  'signed-in users cannot call the binding cleanup trigger function'
);

-- 121.
select is (
  (
    select count(*)::integer
    from unnest(array['public', 'anon', 'authenticated', 'service_role']) as r (role_name)
    where has_function_privilege (
      r.role_name,
      'public.dataset_columns__guard_location_columns()',
      'execute'
    )
  ),
  0,
  'no Data API role can call the location column guard trigger function'
);

-- 122. Dataset-scoped pagination can seek to the next ID in index order.
select has_index (
  'public',
  'datasets__geocoded_addresses',
  'datasets__geocoded_addresses__dataset_id_id_idx',
  array['dataset_id', 'id'],
  'found locations have a dataset and ID pagination index'
);

select * from finish ();

rollback;
