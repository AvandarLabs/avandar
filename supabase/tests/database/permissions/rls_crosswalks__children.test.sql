\set ON_ERROR_STOP on

/**
 * RLS and integrity for the four crosswalk child tables: layouts, columns,
 * dataset memberships, and mappings.
 *
 * Data Sources viewers read every column of a crosswalk in their
 * workspace. A membership is readable only to someone who can view its
 * dataset. A layout is readable when it holds no dataset or one the reader
 * can view, and a mapping exactly when its layout is, so a reader never
 * sees the headers or fills of a dataset they cannot open. Nobody outside
 * the workspace reads any child, and no signed-in user writes any
 * directly: `rpc_crosswalks__save` is the only write path. The composite
 * keys keep a mapping's layout and column, and a membership's layout, in
 * the mapping's own crosswalk. Deletes cascade from the crosswalk, a
 * layout, a column, and a dataset; deleting an entry clears the column's
 * `entry_id`.
 */
begin;

set search_path to extensions, public;

insert into auth.users (id, email, aud, role)
values
  ('c2000001-0000-4000-8000-000000000001'::uuid, 'cw_children_owner@test.dev', 'authenticated', 'authenticated'),
  ('c2000002-0000-4000-8000-000000000002'::uuid, 'cw_children_viewer@test.dev', 'authenticated', 'authenticated'),
  ('c2000003-0000-4000-8000-000000000003'::uuid, 'cw_children_editor@test.dev', 'authenticated', 'authenticated'),
  ('c2000004-0000-4000-8000-000000000004'::uuid, 'cw_children_outsider@test.dev', 'authenticated', 'authenticated'),
  ('c2000005-0000-4000-8000-000000000005'::uuid, 'cw_children_no_role@test.dev', 'authenticated', 'authenticated')
on conflict (id) do nothing;

insert into public.workspaces (id, owner_id, name, slug)
values
  ('c2100001-0000-4000-8000-000000000001'::uuid, 'c2000001-0000-4000-8000-000000000001'::uuid, 'crosswalk children ws', 'crosswalk-children-ws'),
  ('c2100002-0000-4000-8000-000000000002'::uuid, 'c2000004-0000-4000-8000-000000000004'::uuid, 'crosswalk children other', 'crosswalk-children-other')
on conflict (id) do nothing;

insert into public.workspace_memberships (id, workspace_id, user_id)
values
  ('c2200001-0000-4000-8000-000000000001'::uuid, 'c2100001-0000-4000-8000-000000000001'::uuid, 'c2000001-0000-4000-8000-000000000001'::uuid),
  ('c2200002-0000-4000-8000-000000000002'::uuid, 'c2100001-0000-4000-8000-000000000001'::uuid, 'c2000002-0000-4000-8000-000000000002'::uuid),
  ('c2200003-0000-4000-8000-000000000003'::uuid, 'c2100001-0000-4000-8000-000000000001'::uuid, 'c2000003-0000-4000-8000-000000000003'::uuid),
  ('c2200004-0000-4000-8000-000000000004'::uuid, 'c2100002-0000-4000-8000-000000000002'::uuid, 'c2000004-0000-4000-8000-000000000004'::uuid)
on conflict (id) do nothing;

insert into public.user_profiles (id, user_id, workspace_id, membership_id, full_name, display_name)
values
  ('c2300001-0000-4000-8000-000000000001'::uuid, 'c2000001-0000-4000-8000-000000000001'::uuid, 'c2100001-0000-4000-8000-000000000001'::uuid, 'c2200001-0000-4000-8000-000000000001'::uuid, 'Owner', 'Owner'),
  ('c2300002-0000-4000-8000-000000000002'::uuid, 'c2000002-0000-4000-8000-000000000002'::uuid, 'c2100001-0000-4000-8000-000000000001'::uuid, 'c2200002-0000-4000-8000-000000000002'::uuid, 'Viewer', 'Viewer'),
  ('c2300003-0000-4000-8000-000000000003'::uuid, 'c2000003-0000-4000-8000-000000000003'::uuid, 'c2100001-0000-4000-8000-000000000001'::uuid, 'c2200003-0000-4000-8000-000000000003'::uuid, 'Editor', 'Editor'),
  ('c2300004-0000-4000-8000-000000000004'::uuid, 'c2000004-0000-4000-8000-000000000004'::uuid, 'c2100002-0000-4000-8000-000000000002'::uuid, 'c2200004-0000-4000-8000-000000000004'::uuid, 'Outsider', 'Outsider')
on conflict (id) do nothing;

-- The viewer gets Global Viewer, the editor Global Editor. The owner owns
-- the workspace and every dataset.
update public.workspace_memberships wm
set role_group_id = rg.id
from public.role_groups rg
where
  wm.workspace_id = 'c2100001-0000-4000-8000-000000000001'::uuid and
  wm.user_id <> 'c2000001-0000-4000-8000-000000000001'::uuid and
  rg.workspace_id = wm.workspace_id and
  rg.is_builtin and
  rg.name = case wm.user_id
    when 'c2000002-0000-4000-8000-000000000002'::uuid then 'Global Viewer'
    else 'Global Editor'
  end;

-- A member of the workspace with no role group, so no Data Sources role.
insert into public.workspace_memberships (id, workspace_id, user_id)
values ('c2200005-0000-4000-8000-000000000005'::uuid, 'c2100001-0000-4000-8000-000000000001'::uuid, 'c2000005-0000-4000-8000-000000000005'::uuid)
on conflict (id) do nothing;

-- Kings, Queens, and Bronx everyone in the workspace can see, and two
-- restricted datasets that app roles do not reach.
insert into public.datasets (id, workspace_id, owner_id, owner_profile_id, name, source_type, is_restricted)
values
  ('c2450001-0000-4000-8000-000000000001'::uuid, 'c2100001-0000-4000-8000-000000000001'::uuid, 'c2000001-0000-4000-8000-000000000001'::uuid, 'c2300001-0000-4000-8000-000000000001'::uuid, 'Kings line list', 'csv_file'::public.datasets__source_type, false),
  ('c2450002-0000-4000-8000-000000000002'::uuid, 'c2100001-0000-4000-8000-000000000001'::uuid, 'c2000001-0000-4000-8000-000000000001'::uuid, 'c2300001-0000-4000-8000-000000000001'::uuid, 'Restricted list', 'csv_file'::public.datasets__source_type, true),
  ('c2450003-0000-4000-8000-000000000003'::uuid, 'c2100001-0000-4000-8000-000000000001'::uuid, 'c2000001-0000-4000-8000-000000000001'::uuid, 'c2300001-0000-4000-8000-000000000001'::uuid, 'Queens line list', 'csv_file'::public.datasets__source_type, false),
  ('c2450004-0000-4000-8000-000000000004'::uuid, 'c2100001-0000-4000-8000-000000000001'::uuid, 'c2000001-0000-4000-8000-000000000001'::uuid, 'c2300001-0000-4000-8000-000000000001'::uuid, 'Bronx line list', 'csv_file'::public.datasets__source_type, false),
  ('c2450005-0000-4000-8000-000000000005'::uuid, 'c2100001-0000-4000-8000-000000000001'::uuid, 'c2000001-0000-4000-8000-000000000001'::uuid, 'c2300001-0000-4000-8000-000000000001'::uuid, 'Staten Island line list', 'csv_file'::public.datasets__source_type, true)
on conflict (id) do nothing;

insert into public.data_dictionaries (id, workspace_id, owner_id, owner_profile_id, name)
values ('c2400001-0000-4000-8000-000000000001'::uuid, 'c2100001-0000-4000-8000-000000000001'::uuid, 'c2000001-0000-4000-8000-000000000001'::uuid, 'c2300001-0000-4000-8000-000000000001'::uuid, 'NYS codes');

insert into public.data_dictionaries__entries (id, workspace_id, dictionary_id, name, kind, position)
values ('c2600001-0000-4000-8000-000000000001'::uuid, 'c2100001-0000-4000-8000-000000000001'::uuid, 'c2400001-0000-4000-8000-000000000001'::uuid, 'sex', 'categorical', 0);

-- The crosswalk under test, and a second one whose layout and column the
-- composite keys must keep out of the first.
insert into public.crosswalks (id, workspace_id, owner_id, owner_profile_id, name)
values
  ('c2700001-0000-4000-8000-000000000001'::uuid, 'c2100001-0000-4000-8000-000000000001'::uuid, 'c2000001-0000-4000-8000-000000000001'::uuid, 'c2300001-0000-4000-8000-000000000001'::uuid, 'Kings and Queens'),
  ('c2700002-0000-4000-8000-000000000002'::uuid, 'c2100001-0000-4000-8000-000000000001'::uuid, 'c2000001-0000-4000-8000-000000000001'::uuid, 'c2300001-0000-4000-8000-000000000001'::uuid, 'Another crosswalk');

insert into public.crosswalks__layouts (id, workspace_id, crosswalk_id, signature, column_names, is_reference, status)
values
  ('c2710001-0000-4000-8000-000000000001'::uuid, 'c2100001-0000-4000-8000-000000000001'::uuid, 'c2700001-0000-4000-8000-000000000001'::uuid, 'l1.0000000000000001', array['case_id', 'sex'], true, 'mapped'),
  ('c2710002-0000-4000-8000-000000000002'::uuid, 'c2100001-0000-4000-8000-000000000001'::uuid, 'c2700001-0000-4000-8000-000000000001'::uuid, 'l1.0000000000000002', array['CaseNo', 'GENDER'], false, 'to_do'),
  ('c2710009-0000-4000-8000-000000000009'::uuid, 'c2100001-0000-4000-8000-000000000001'::uuid, 'c2700002-0000-4000-8000-000000000002'::uuid, 'l1.0000000000000009', array['id'], true, 'mapped'),
  ('c2710003-0000-4000-8000-000000000003'::uuid, 'c2100001-0000-4000-8000-000000000001'::uuid, 'c2700001-0000-4000-8000-000000000001'::uuid, 'l1.0000000000000005', array['STATEN_ID', 'STATEN_SEX'], false, 'to_do'),
  ('c2710004-0000-4000-8000-000000000004'::uuid, 'c2100001-0000-4000-8000-000000000001'::uuid, 'c2700001-0000-4000-8000-000000000001'::uuid, 'l1.0000000000000006', array['county'], false, 'to_do');

insert into public.crosswalks__columns (id, workspace_id, crosswalk_id, name, position, data_type, entry_id)
values
  ('c2720001-0000-4000-8000-000000000001'::uuid, 'c2100001-0000-4000-8000-000000000001'::uuid, 'c2700001-0000-4000-8000-000000000001'::uuid, 'case_id', 0, 'varchar', null),
  ('c2720002-0000-4000-8000-000000000002'::uuid, 'c2100001-0000-4000-8000-000000000001'::uuid, 'c2700001-0000-4000-8000-000000000001'::uuid, 'sex', 1, 'varchar', 'c2600001-0000-4000-8000-000000000001'::uuid),
  ('c2720009-0000-4000-8000-000000000009'::uuid, 'c2100001-0000-4000-8000-000000000001'::uuid, 'c2700002-0000-4000-8000-000000000002'::uuid, 'id', 0, 'varchar', null);

insert into public.crosswalks__datasets (id, workspace_id, crosswalk_id, dataset_id, layout_id)
values
  ('c2730001-0000-4000-8000-000000000001'::uuid, 'c2100001-0000-4000-8000-000000000001'::uuid, 'c2700001-0000-4000-8000-000000000001'::uuid, 'c2450001-0000-4000-8000-000000000001'::uuid, 'c2710001-0000-4000-8000-000000000001'::uuid),
  ('c2730002-0000-4000-8000-000000000002'::uuid, 'c2100001-0000-4000-8000-000000000001'::uuid, 'c2700001-0000-4000-8000-000000000001'::uuid, 'c2450002-0000-4000-8000-000000000002'::uuid, 'c2710002-0000-4000-8000-000000000002'::uuid),
  ('c2730003-0000-4000-8000-000000000003'::uuid, 'c2100001-0000-4000-8000-000000000001'::uuid, 'c2700001-0000-4000-8000-000000000001'::uuid, 'c2450003-0000-4000-8000-000000000003'::uuid, 'c2710002-0000-4000-8000-000000000002'::uuid),
  ('c2730004-0000-4000-8000-000000000004'::uuid, 'c2100001-0000-4000-8000-000000000001'::uuid, 'c2700001-0000-4000-8000-000000000001'::uuid, 'c2450005-0000-4000-8000-000000000005'::uuid, 'c2710003-0000-4000-8000-000000000003'::uuid),
  ('c2730009-0000-4000-8000-000000000009'::uuid, 'c2100001-0000-4000-8000-000000000001'::uuid, 'c2700002-0000-4000-8000-000000000002'::uuid, 'c2450005-0000-4000-8000-000000000005'::uuid, 'c2710009-0000-4000-8000-000000000009'::uuid);

insert into public.crosswalks__mappings (id, workspace_id, crosswalk_id, layout_id, column_id, fill, status, confidence, reason)
values
  ('c2740001-0000-4000-8000-000000000001'::uuid, 'c2100001-0000-4000-8000-000000000001'::uuid, 'c2700001-0000-4000-8000-000000000001'::uuid, 'c2710001-0000-4000-8000-000000000001'::uuid, 'c2720001-0000-4000-8000-000000000001'::uuid, '{"version":1,"kind":"column","source_column":"case_id","convert":null,"code_list_id":null,"holds_labels":false}'::jsonb, 'confirmed', null, null),
  ('c2740002-0000-4000-8000-000000000002'::uuid, 'c2100001-0000-4000-8000-000000000001'::uuid, 'c2700001-0000-4000-8000-000000000001'::uuid, 'c2710001-0000-4000-8000-000000000001'::uuid, 'c2720002-0000-4000-8000-000000000002'::uuid, '{"version":1,"kind":"column","source_column":"sex","convert":null,"code_list_id":null,"holds_labels":false}'::jsonb, 'confirmed', null, null),
  ('c2740003-0000-4000-8000-000000000003'::uuid, 'c2100001-0000-4000-8000-000000000001'::uuid, 'c2700001-0000-4000-8000-000000000001'::uuid, 'c2710002-0000-4000-8000-000000000002'::uuid, 'c2720001-0000-4000-8000-000000000001'::uuid, '{"version":1,"kind":"column","source_column":"CaseNo","convert":null,"code_list_id":null,"holds_labels":false}'::jsonb, 'suggested', 0.9, 'name_and_type'),
  ('c2740004-0000-4000-8000-000000000004'::uuid, 'c2100001-0000-4000-8000-000000000001'::uuid, 'c2700001-0000-4000-8000-000000000001'::uuid, 'c2710002-0000-4000-8000-000000000002'::uuid, 'c2720002-0000-4000-8000-000000000002'::uuid, '{"version":1,"kind":"column","source_column":"GENDER","convert":null,"code_list_id":null,"holds_labels":false}'::jsonb, 'suggested', 0.5, 'same_values'),
  ('c2740005-0000-4000-8000-000000000005'::uuid, 'c2100001-0000-4000-8000-000000000001'::uuid, 'c2700001-0000-4000-8000-000000000001'::uuid, 'c2710003-0000-4000-8000-000000000003'::uuid, 'c2720001-0000-4000-8000-000000000001'::uuid, '{"version":1,"kind":"column","source_column":"STATEN_ID","convert":null,"code_list_id":null,"holds_labels":false}'::jsonb, 'suggested', 0.7, 'name_and_type'),
  ('c2740006-0000-4000-8000-000000000006'::uuid, 'c2100001-0000-4000-8000-000000000001'::uuid, 'c2700001-0000-4000-8000-000000000001'::uuid, 'c2710003-0000-4000-8000-000000000003'::uuid, 'c2720002-0000-4000-8000-000000000002'::uuid, '{"version":1,"kind":"constant","value":"U"}'::jsonb, 'confirmed', null, null),
  ('c2740009-0000-4000-8000-000000000009'::uuid, 'c2100001-0000-4000-8000-000000000001'::uuid, 'c2700002-0000-4000-8000-000000000002'::uuid, 'c2710009-0000-4000-8000-000000000009'::uuid, 'c2720009-0000-4000-8000-000000000009'::uuid, '{"version":1,"kind":"column","source_column":"id","convert":null,"code_list_id":null,"holds_labels":false}'::jsonb, 'confirmed', null, null);

-- Counts the rows of one child table of the first crosswalk that a user
-- can read.
create function pg_temp.visible_rows (p_user_id uuid, p_table text) returns integer language plpgsql as $$
declare
  v_count integer;
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p_user_id, 'role', 'authenticated')::text, true);
  set local role authenticated;
  execute format(
    'select count(*)::int from public.%I where crosswalk_id = %L::uuid',
    p_table,
    'c2700001-0000-4000-8000-000000000001'
  )
  into v_count;
  reset role;
  return v_count;
end;
$$;

-- Runs one query that returns a single text value as a signed-in user.
create function pg_temp.read_as (p_user_id uuid, p_sql text) returns text language plpgsql as $$
declare
  v_value text;
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p_user_id, 'role', 'authenticated')::text, true);
  set local role authenticated;
  execute p_sql into v_value;
  reset role;
  return v_value;
end;
$$;

select plan (48);

-- Reading.

-- 1.
select is (
  pg_temp.read_as (
    'c2000002-0000-4000-8000-000000000002'::uuid,
    $q$
      select string_agg(id::text, ',' order by id)
      from public.crosswalks__layouts
      where crosswalk_id = 'c2700001-0000-4000-8000-000000000001'::uuid
    $q$
  ),
  'c2710001-0000-4000-8000-000000000001,c2710002-0000-4000-8000-000000000002,c2710004-0000-4000-8000-000000000004',
  'a viewer reads every layout except the one holding only a dataset they cannot open'
);

-- 2.
select is (
  pg_temp.visible_rows ('c2000002-0000-4000-8000-000000000002'::uuid, 'crosswalks__columns'),
  2,
  'a viewer reads the crosswalk''s columns'
);

-- 3.
select is (
  pg_temp.read_as (
    'c2000002-0000-4000-8000-000000000002'::uuid,
    $q$
      select string_agg(id::text, ',' order by id)
      from public.crosswalks__mappings
      where crosswalk_id = 'c2700001-0000-4000-8000-000000000001'::uuid
    $q$
  ),
  'c2740001-0000-4000-8000-000000000001,c2740002-0000-4000-8000-000000000002,c2740003-0000-4000-8000-000000000003,c2740004-0000-4000-8000-000000000004',
  'a viewer reads no mapping of a layout holding only a dataset they cannot open'
);

-- 4.
select is (
  pg_temp.visible_rows ('c2000002-0000-4000-8000-000000000002'::uuid, 'crosswalks__datasets'),
  2,
  'a viewer reads the memberships of the datasets they can view, and not the restricted one'
);

-- 5.
select is (
  pg_temp.visible_rows ('c2000001-0000-4000-8000-000000000001'::uuid, 'crosswalks__datasets'),
  4,
  'the owner of the restricted datasets reads every membership'
);

-- 6.
select is (
  pg_temp.visible_rows ('c2000004-0000-4000-8000-000000000004'::uuid, 'crosswalks__layouts') +
  pg_temp.visible_rows ('c2000004-0000-4000-8000-000000000004'::uuid, 'crosswalks__columns') +
  pg_temp.visible_rows ('c2000004-0000-4000-8000-000000000004'::uuid, 'crosswalks__datasets') +
  pg_temp.visible_rows ('c2000004-0000-4000-8000-000000000004'::uuid, 'crosswalks__mappings'),
  0,
  'a user outside the workspace reads no child of the crosswalk'
);

-- 7.
select throws_ok (
  $t7$
  set local role anon;
  select count(*) from public.crosswalks__layouts;
  $t7$,
  '42501',
  null,
  'anon cannot select crosswalk layouts'
);
reset role;

-- 8.
select is (
  pg_temp.read_as (
    'c2000002-0000-4000-8000-000000000002'::uuid,
    $q$
      select format(
        'layout=%s mappings=%s hidden_membership=%s',
        (select count(*) from public.crosswalks__layouts where id = 'c2710002-0000-4000-8000-000000000002'::uuid),
        (select count(*) from public.crosswalks__mappings where layout_id = 'c2710002-0000-4000-8000-000000000002'::uuid),
        (select count(*) from public.crosswalks__datasets where dataset_id = 'c2450002-0000-4000-8000-000000000002'::uuid)
      )
    $q$
  ),
  'layout=1 mappings=2 hidden_membership=0',
  'a viewer reads a layout shared with a dataset they cannot open, and its mappings, but not that dataset''s membership'
);

-- 9.
select is (
  pg_temp.read_as (
    'c2000002-0000-4000-8000-000000000002'::uuid,
    $q$
      select count(*)
      from public.crosswalks__layouts
      where id = 'c2710004-0000-4000-8000-000000000004'::uuid
    $q$
  ),
  '1',
  'a viewer reads a layout that holds no dataset'
);

-- 10.
select is (
  pg_temp.read_as (
    'c2000001-0000-4000-8000-000000000001'::uuid,
    $q$
      select format(
        'layouts=%s mappings=%s',
        (select count(*) from public.crosswalks__layouts where crosswalk_id = 'c2700001-0000-4000-8000-000000000001'::uuid),
        (select count(*) from public.crosswalks__mappings where crosswalk_id = 'c2700001-0000-4000-8000-000000000001'::uuid)
      )
    $q$
  ),
  'layouts=4 mappings=6',
  'the owner of the restricted datasets reads every layout and mapping'
);

insert into public.resource_shares (id, workspace_id, resource_type, resource_id, principal_type, principal_id, role)
values ('c2750001-0000-4000-8000-000000000001'::uuid, 'c2100001-0000-4000-8000-000000000001'::uuid, 'dataset', 'c2450005-0000-4000-8000-000000000005'::uuid, 'user', 'c2000002-0000-4000-8000-000000000002'::uuid, 'viewer');

-- 11.
select is (
  pg_temp.read_as (
    'c2000002-0000-4000-8000-000000000002'::uuid,
    $q$
      select format(
        'layout=%s mappings=%s',
        (select count(*) from public.crosswalks__layouts where id = 'c2710003-0000-4000-8000-000000000003'::uuid),
        (select count(*) from public.crosswalks__mappings where layout_id = 'c2710003-0000-4000-8000-000000000003'::uuid)
      )
    $q$
  ),
  'layout=1 mappings=2',
  'a viewer share on the restricted dataset makes its layout and mappings readable'
);

delete from public.resource_shares where id = 'c2750001-0000-4000-8000-000000000001'::uuid;

-- 12.
select is (
  pg_temp.read_as (
    'c2000002-0000-4000-8000-000000000002'::uuid,
    $q$
      select format(
        'layout=%s mappings=%s',
        (select count(*) from public.crosswalks__layouts where id = 'c2710003-0000-4000-8000-000000000003'::uuid),
        (select count(*) from public.crosswalks__mappings where layout_id = 'c2710003-0000-4000-8000-000000000003'::uuid)
      )
    $q$
  ),
  'layout=0 mappings=0',
  'removing the share hides the layout and its mappings again'
);

-- 13.
select is (
  pg_temp.read_as (
    'c2000002-0000-4000-8000-000000000002'::uuid,
    $q$
      select format(
        'layouts=%s mappings=%s',
        (select count(*) from public.crosswalks__layouts where crosswalk_id = 'c2700002-0000-4000-8000-000000000002'::uuid),
        (select count(*) from public.crosswalks__mappings where crosswalk_id = 'c2700002-0000-4000-8000-000000000002'::uuid)
      )
    $q$
  ),
  'layouts=0 mappings=0',
  'a reference layout holding only a dataset the viewer cannot open is hidden like any other'
);

-- 14.
select ok (
  has_function_privilege('authenticated', 'public.crosswalks__can_view_layout(uuid)', 'execute') and
  not has_function_privilege('anon', 'public.crosswalks__can_view_layout(uuid)', 'execute') and
  has_function_privilege('authenticated', 'public.crosswalks__visible_layout_ids()', 'execute') and
  not has_function_privilege('anon', 'public.crosswalks__visible_layout_ids()', 'execute'),
  'the visibility helpers run in signed-in users'' policies and not for anonymous callers'
);

-- 15.
select is (
  pg_temp.read_as (
    'c2000005-0000-4000-8000-000000000005'::uuid,
    $q$
      select count(*)
      from public.crosswalks__visible_layout_ids ()
    $q$
  ),
  '0',
  'a workspace member with no Data Sources role lists no visible layout ids'
);

-- 16.
select is (
  pg_temp.visible_rows ('c2000005-0000-4000-8000-000000000005'::uuid, 'crosswalks__layouts') +
  pg_temp.visible_rows ('c2000005-0000-4000-8000-000000000005'::uuid, 'crosswalks__mappings'),
  0,
  'a workspace member with no Data Sources role reads no crosswalk layouts or mappings'
);

-- 17.
select is (
  pg_temp.read_as (
    'c2000002-0000-4000-8000-000000000002'::uuid,
    $q$
      select string_agg(id::text, ',' order by id)
      from public.crosswalks__visible_layout_ids () as id
    $q$
  ),
  'c2710001-0000-4000-8000-000000000001,c2710002-0000-4000-8000-000000000002,c2710004-0000-4000-8000-000000000004',
  'a Data Sources viewer lists the layouts they can see'
);

-- Direct writes, refused by the missing grants whatever the role.

-- 18.
select throws_ok (
  $t8$
  set local role authenticated;
  select set_config('request.jwt.claims', '{"sub":"c2000003-0000-4000-8000-000000000003","role":"authenticated"}', true);
  insert into public.crosswalks__layouts (workspace_id, crosswalk_id, signature, column_names)
  values ('c2100001-0000-4000-8000-000000000001'::uuid, 'c2700001-0000-4000-8000-000000000001'::uuid, 'l1.000000000000000a', array['zip']);
  $t8$,
  '42501',
  null,
  'an editor cannot insert a layout directly'
);
reset role;

-- 19.
select throws_ok (
  $t9$
  set local role authenticated;
  select set_config('request.jwt.claims', '{"sub":"c2000003-0000-4000-8000-000000000003","role":"authenticated"}', true);
  update public.crosswalks__columns set name = 'direct' where id = 'c2720001-0000-4000-8000-000000000001'::uuid;
  $t9$,
  '42501',
  null,
  'an editor cannot rename a column directly'
);
reset role;

-- 20.
select throws_ok (
  $t10$
  set local role authenticated;
  select set_config('request.jwt.claims', '{"sub":"c2000003-0000-4000-8000-000000000003","role":"authenticated"}', true);
  insert into public.crosswalks__datasets (workspace_id, crosswalk_id, dataset_id, layout_id)
  values ('c2100001-0000-4000-8000-000000000001'::uuid, 'c2700001-0000-4000-8000-000000000001'::uuid, 'c2450004-0000-4000-8000-000000000004'::uuid, 'c2710001-0000-4000-8000-000000000001'::uuid);
  $t10$,
  '42501',
  null,
  'an editor cannot add a dataset to a crosswalk directly'
);
reset role;

-- 21.
select throws_ok (
  $t11$
  set local role authenticated;
  select set_config('request.jwt.claims', '{"sub":"c2000003-0000-4000-8000-000000000003","role":"authenticated"}', true);
  delete from public.crosswalks__mappings where id = 'c2740003-0000-4000-8000-000000000003'::uuid;
  $t11$,
  '42501',
  null,
  'an editor cannot delete a mapping directly'
);
reset role;

-- Integrity, as the table owner.

-- 22.
select throws_ok (
  $t12$
  insert into public.crosswalks__layouts (workspace_id, crosswalk_id, signature, column_names, is_reference, status)
  values ('c2100001-0000-4000-8000-000000000001'::uuid, 'c2700001-0000-4000-8000-000000000001'::uuid, 'l1.0000000000000003', array['zip'], true, 'mapped');
  $t12$,
  '23505',
  null,
  'a crosswalk has at most one reference layout'
);

-- 23.
select throws_ok (
  $t13$
  update public.crosswalks__layouts set status = 'review' where id = 'c2710001-0000-4000-8000-000000000001'::uuid;
  $t13$,
  '23514',
  null,
  'the reference layout is always mapped'
);

-- 24.
select throws_ok (
  $t14$
  insert into public.crosswalks__layouts (workspace_id, crosswalk_id, signature, column_names)
  values ('c2100001-0000-4000-8000-000000000001'::uuid, 'c2700001-0000-4000-8000-000000000001'::uuid, 'l1.0000000000000002', array['zip']);
  $t14$,
  '23505',
  null,
  'two layouts of one crosswalk cannot share a signature'
);

-- 25.
select throws_ok (
  $t15$
  insert into public.crosswalks__layouts (workspace_id, crosswalk_id, signature, column_names)
  values ('c2100001-0000-4000-8000-000000000001'::uuid, 'c2700001-0000-4000-8000-000000000001'::uuid, 'l1.0000000000000004', array[]::text[]);
  $t15$,
  '23514',
  null,
  'a layout has at least one column'
);

-- 26.
select throws_ok (
  $t16$
  insert into public.crosswalks__columns (workspace_id, crosswalk_id, name, position, data_type)
  values ('c2100001-0000-4000-8000-000000000001'::uuid, 'c2700001-0000-4000-8000-000000000001'::uuid, 'CASE_ID', 2, 'varchar');
  $t16$,
  '23505',
  null,
  'two columns of one crosswalk cannot share a name ignoring case'
);

-- 27.
select throws_ok (
  $t17$
  insert into public.crosswalks__columns (workspace_id, crosswalk_id, name, position, data_type)
  values ('c2100001-0000-4000-8000-000000000001'::uuid, 'c2700001-0000-4000-8000-000000000001'::uuid, ' county ', 2, 'varchar');
  $t17$,
  '23514',
  null,
  'a column name is stored trimmed'
);

-- 28.
select throws_ok (
  $t18$
  insert into public.crosswalks__columns (workspace_id, crosswalk_id, name, position, data_type)
  values ('c2100001-0000-4000-8000-000000000001'::uuid, 'c2700001-0000-4000-8000-000000000001'::uuid, '', 2, 'varchar');
  $t18$,
  '23514',
  null,
  'a column needs a name'
);

-- 29.
select throws_ok (
  $t19$
  insert into public.crosswalks__mappings (workspace_id, crosswalk_id, layout_id, column_id, fill)
  values ('c2100001-0000-4000-8000-000000000001'::uuid, 'c2700001-0000-4000-8000-000000000001'::uuid, 'c2710009-0000-4000-8000-000000000009'::uuid, 'c2720001-0000-4000-8000-000000000001'::uuid, '{"version":1,"kind":"empty"}'::jsonb);
  $t19$,
  '23503',
  null,
  'a mapping cannot use another crosswalk''s layout'
);

-- 30.
select throws_ok (
  $t20$
  insert into public.crosswalks__mappings (workspace_id, crosswalk_id, layout_id, column_id, fill)
  values ('c2100001-0000-4000-8000-000000000001'::uuid, 'c2700001-0000-4000-8000-000000000001'::uuid, 'c2710001-0000-4000-8000-000000000001'::uuid, 'c2720009-0000-4000-8000-000000000009'::uuid, '{"version":1,"kind":"empty"}'::jsonb);
  $t20$,
  '23503',
  null,
  'a mapping cannot fill another crosswalk''s column'
);

-- 31.
select throws_ok (
  $t21$
  insert into public.crosswalks__datasets (workspace_id, crosswalk_id, dataset_id, layout_id)
  values ('c2100001-0000-4000-8000-000000000001'::uuid, 'c2700001-0000-4000-8000-000000000001'::uuid, 'c2450004-0000-4000-8000-000000000004'::uuid, 'c2710009-0000-4000-8000-000000000009'::uuid);
  $t21$,
  '23503',
  null,
  'a dataset cannot join another crosswalk''s layout'
);

-- 32.
select throws_ok (
  $t22$
  insert into public.crosswalks__mappings (workspace_id, crosswalk_id, layout_id, column_id, fill)
  values ('c2100001-0000-4000-8000-000000000001'::uuid, 'c2700001-0000-4000-8000-000000000001'::uuid, 'c2710001-0000-4000-8000-000000000001'::uuid, 'c2720001-0000-4000-8000-000000000001'::uuid, '{"version":1,"kind":"empty"}'::jsonb);
  $t22$,
  '23505',
  null,
  'a layout fills a column at most once'
);

-- 33.
select throws_ok (
  $t23$
  update public.crosswalks__mappings set confidence = 1.5 where id = 'c2740003-0000-4000-8000-000000000003'::uuid;
  $t23$,
  '23514',
  null,
  'a confidence is between 0 and 1'
);

-- 34.
select throws_ok (
  $t24$
  update public.crosswalks__mappings set fill = '[]'::jsonb where id = 'c2740003-0000-4000-8000-000000000003'::uuid;
  $t24$,
  '23514',
  null,
  'a fill is an object'
);

-- 35.
select throws_ok (
  $t25$
  insert into public.crosswalks__datasets (workspace_id, crosswalk_id, dataset_id, layout_id)
  values ('c2100001-0000-4000-8000-000000000001'::uuid, 'c2700001-0000-4000-8000-000000000001'::uuid, 'c2450001-0000-4000-8000-000000000001'::uuid, 'c2710002-0000-4000-8000-000000000002'::uuid);
  $t25$,
  '23505',
  null,
  'a dataset joins one layout of a crosswalk'
);

-- What deletes take with them, as the table owner.

delete from public.data_dictionaries__entries where id = 'c2600001-0000-4000-8000-000000000001'::uuid;

-- 36.
select is (
  (select entry_id from public.crosswalks__columns where id = 'c2720002-0000-4000-8000-000000000002'::uuid),
  null::uuid,
  'deleting an entry keeps the column and clears its entry'
);

delete from public.crosswalks__columns where id = 'c2720002-0000-4000-8000-000000000002'::uuid;

-- 37.
select is (
  (select count(*)::int from public.crosswalks__mappings where column_id = 'c2720002-0000-4000-8000-000000000002'::uuid),
  0,
  'deleting a column deletes its mappings'
);

delete from public.crosswalks__layouts where id = 'c2710002-0000-4000-8000-000000000002'::uuid;

-- 38.
select is (
  (select count(*)::int from public.crosswalks__datasets where layout_id = 'c2710002-0000-4000-8000-000000000002'::uuid) +
  (select count(*)::int from public.crosswalks__mappings where layout_id = 'c2710002-0000-4000-8000-000000000002'::uuid),
  0,
  'deleting a layout deletes its memberships and mappings'
);

delete from public.datasets where id = 'c2450001-0000-4000-8000-000000000001'::uuid;

-- 39.
select is (
  (select count(*)::int from public.crosswalks__datasets where dataset_id = 'c2450001-0000-4000-8000-000000000001'::uuid),
  0,
  'deleting a dataset removes it from every crosswalk'
);

delete from public.crosswalks where id = 'c2700001-0000-4000-8000-000000000001'::uuid;

-- 40.
select is (
  (select count(*)::int from public.crosswalks__layouts where crosswalk_id = 'c2700001-0000-4000-8000-000000000001'::uuid) +
  (select count(*)::int from public.crosswalks__columns where crosswalk_id = 'c2700001-0000-4000-8000-000000000001'::uuid) +
  (select count(*)::int from public.crosswalks__datasets where crosswalk_id = 'c2700001-0000-4000-8000-000000000001'::uuid) +
  (select count(*)::int from public.crosswalks__mappings where crosswalk_id = 'c2700001-0000-4000-8000-000000000001'::uuid),
  0,
  'deleting a crosswalk deletes every child'
);

-- Shape.

-- 41.
select col_type_is ('public', 'crosswalks__layouts', 'status', 'public', 'crosswalks__layout_status', 'a layout''s status is the layout status enum');

-- 42.
select col_type_is ('public', 'crosswalks__mappings', 'reason', 'public', 'crosswalks__mapping_reason', 'a mapping''s reason is the mapping reason enum');

-- 43.
select has_index ('public', 'crosswalks__datasets', 'idx_crosswalks__datasets__dataset_id', 'deleting a dataset finds its memberships by index');

-- 44.
select has_index (
  'public',
  'crosswalks__datasets',
  'idx_crosswalks__datasets__layout_id_dataset_id',
  array['layout_id', 'dataset_id'],
  'a layout''s datasets are read from one index'
);

-- The second crosswalk now has an empty layout. Its workspace's new owner
-- has no membership there and can still read mappings of layouts they see.
delete from public.crosswalks__datasets where crosswalk_id = 'c2700002-0000-4000-8000-000000000002'::uuid;

update public.workspaces
set owner_id = 'c2000004-0000-4000-8000-000000000004'::uuid
where id = 'c2100001-0000-4000-8000-000000000001'::uuid;

select is (
  pg_temp.read_as (
    'c2000004-0000-4000-8000-000000000004'::uuid,
    $q$
      select format(
        'layouts=%s mappings=%s',
        (select count(*) from public.crosswalks__layouts where crosswalk_id = 'c2700002-0000-4000-8000-000000000002'::uuid),
        (select count(*) from public.crosswalks__mappings where crosswalk_id = 'c2700002-0000-4000-8000-000000000002'::uuid)
      )
    $q$
  ),
  'layouts=1 mappings=1',
  'a workspace owner without a membership reads the mappings of a visible layout'
);

select is (
  pg_temp.read_as (
    'c2000004-0000-4000-8000-000000000004'::uuid,
    $q$
      select public.rpc_crosswalks__list_mappings ('c2700002-0000-4000-8000-000000000002'::uuid) -> 0 ->> 'id'
    $q$
  ),
  'c2740009-0000-4000-8000-000000000009',
  'the scoped read includes mappings of a visible layout for a workspace owner without a membership'
);

-- Restore the restricted membership before checking scoped reads as a viewer.
insert into public.crosswalks__datasets (workspace_id, crosswalk_id, layout_id, dataset_id)
values ('c2100001-0000-4000-8000-000000000001', 'c2700002-0000-4000-8000-000000000002', 'c2710009-0000-4000-8000-000000000009', 'c2450005-0000-4000-8000-000000000005');

select is (
  pg_temp.read_as (
    'c2000002-0000-4000-8000-000000000002'::uuid,
    $q$select public.rpc_crosswalks__list_mappings ('c2700002-0000-4000-8000-000000000002'::uuid)::text$q$
  ),
  '[]',
  'the scoped read omits mappings of a layout holding only a restricted dataset'
);

select is (
  pg_temp.read_as (
    'c2000005-0000-4000-8000-000000000005'::uuid,
    $q$select public.rpc_crosswalks__list_mappings ('c2700002-0000-4000-8000-000000000002'::uuid)::text$q$
  ),
  '[]',
  'the scoped read returns no mappings for a member without a Data Sources role'
);

select * from finish ();

rollback;
