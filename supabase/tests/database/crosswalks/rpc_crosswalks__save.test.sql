\set ON_ERROR_STOP on

/**
 * `rpc_crosswalks__save` replaces one crosswalk's settings, columns,
 * layouts, dataset memberships, and mappings in one transaction. Only a
 * Data Sources editor can call it; every refusal raises a stable `hint`
 * and changes nothing. Ids stay stable across saves, a dropped layout
 * takes its mappings with it, a membership whose dataset the caller
 * cannot view survives every save, and so does a layout that holds only
 * such datasets, with its mappings.
 */
begin;

set search_path to extensions, public;

create function pg_temp.error_hint (p_sql text) returns text language plpgsql as $$
declare
  v_hint text;
begin
  execute p_sql;
  return 'no error';
exception
  when others then
    get stacked diagnostics v_hint = pg_exception_hint;
    return v_hint;
end;
$$;

-- The first save's payload, one function per argument. Tests change one
-- piece with `jsonb_set` or `||` and pass the rest as they are.
create function pg_temp.base_settings () returns jsonb language sql as $$
  select jsonb_build_object(
    'name', 'Kings and Queens',
    'description', 'Every borough line list on one layout.',
    'codes_output_as', 'labels',
    'adds_source_column', true
  );
$$;

create function pg_temp.base_columns () returns jsonb language sql as $$
  select '[
    {"id":"c4720001-0000-4000-8000-000000000001","name":"case_id","position":0,"data_type":"varchar","entry_id":null},
    {"id":"c4720002-0000-4000-8000-000000000002","name":"sex","position":1,"data_type":"varchar","entry_id":"c4600001-0000-4000-8000-000000000001"},
    {"id":"c4720003-0000-4000-8000-000000000003","name":"onset","position":2,"data_type":"date","entry_id":null}
  ]'::jsonb;
$$;

create function pg_temp.base_layouts () returns jsonb language sql as $$
  select '[
    {"id":"c4710001-0000-4000-8000-000000000001","signature":"l1.0000000000000001","column_names":["case_id","sex","onset"],"is_reference":true,"status":"mapped"},
    {"id":"c4710002-0000-4000-8000-000000000002","signature":"l1.0000000000000002","column_names":["CaseNo","GENDER","onset_dt"],"is_reference":false,"status":"to_do"},
    {"id":"c4710003-0000-4000-8000-000000000003","signature":"l1.0000000000000003","column_names":["caseno"],"is_reference":false,"status":"review"}
  ]'::jsonb;
$$;

create function pg_temp.base_datasets () returns jsonb language sql as $$
  select '[
    {"dataset_id":"c4450001-0000-4000-8000-000000000001","layout_id":"c4710002-0000-4000-8000-000000000002"},
    {"dataset_id":"c4450002-0000-4000-8000-000000000002","layout_id":"c4710002-0000-4000-8000-000000000002"},
    {"dataset_id":"c4450003-0000-4000-8000-000000000003","layout_id":"c4710001-0000-4000-8000-000000000001"}
  ]'::jsonb;
$$;

create function pg_temp.base_mappings () returns jsonb language sql as $$
  select '[
    {"id":"c4730001-0000-4000-8000-000000000001","layout_id":"c4710001-0000-4000-8000-000000000001","column_id":"c4720001-0000-4000-8000-000000000001","fill":{"version":1,"kind":"column","source_column":"case_id","convert":null,"code_list_id":null,"holds_labels":false},"status":"confirmed","confidence":null,"reason":null},
    {"id":"c4730002-0000-4000-8000-000000000002","layout_id":"c4710002-0000-4000-8000-000000000002","column_id":"c4720001-0000-4000-8000-000000000001","fill":{"version":1,"kind":"column","source_column":"CaseNo","convert":null,"code_list_id":null,"holds_labels":false},"status":"suggested","confidence":0.92,"reason":"name_and_type"},
    {"id":"c4730003-0000-4000-8000-000000000003","layout_id":"c4710002-0000-4000-8000-000000000002","column_id":"c4720002-0000-4000-8000-000000000002","fill":{"version":1,"kind":"column","source_column":"GENDER","convert":null,"code_list_id":"c4500001-0000-4000-8000-000000000001","holds_labels":false},"status":"confirmed","confidence":null,"reason":null},
    {"id":"c4730004-0000-4000-8000-000000000004","layout_id":"c4710003-0000-4000-8000-000000000003","column_id":"c4720001-0000-4000-8000-000000000001","fill":{"version":1,"kind":"column","source_column":"caseno","convert":null,"code_list_id":null,"holds_labels":false},"status":"suggested","confidence":0.8,"reason":"similar_layout"},
    {"id":"c4730005-0000-4000-8000-000000000005","layout_id":"c4710002-0000-4000-8000-000000000002","column_id":"c4720003-0000-4000-8000-000000000003","fill":{"version":1,"kind":"column","source_column":"onset_dt","convert":{"kind":"parse_date","format":"%m/%d/%Y"},"code_list_id":null,"holds_labels":false},"status":"confirmed","confidence":null,"reason":null}
  ]'::jsonb;
$$;

-- Runs one save and returns its hint, or 'no error'. By default the
-- editor saves the first payload into the crosswalk under test.
create function pg_temp.save (
  p_settings jsonb default pg_temp.base_settings (),
  p_columns jsonb default pg_temp.base_columns (),
  p_layouts jsonb default pg_temp.base_layouts (),
  p_datasets jsonb default pg_temp.base_datasets (),
  p_mappings jsonb default pg_temp.base_mappings (),
  p_user_id uuid default 'c4000002-0000-4000-8000-000000000002'::uuid,
  p_crosswalk_id uuid default 'c4700001-0000-4000-8000-000000000001'::uuid
) returns text language plpgsql as $$
begin
  return pg_temp.error_hint (format(
    $s$
      set local role authenticated;
      select set_config('request.jwt.claims', %L, true);
      select public.rpc_crosswalks__save (%L::uuid, %L::jsonb, %L::jsonb, %L::jsonb, %L::jsonb, %L::jsonb);
    $s$,
    json_build_object('sub', p_user_id, 'role', 'authenticated')::text,
    p_crosswalk_id,
    p_settings,
    p_columns,
    p_layouts,
    p_datasets,
    p_mappings
  ));
end;
$$;

insert into auth.users (id, email, aud, role)
values
  ('c4000001-0000-4000-8000-000000000001'::uuid, 'cw_save_owner@test.dev', 'authenticated', 'authenticated'),
  ('c4000002-0000-4000-8000-000000000002'::uuid, 'cw_save_editor@test.dev', 'authenticated', 'authenticated'),
  ('c4000003-0000-4000-8000-000000000003'::uuid, 'cw_save_viewer@test.dev', 'authenticated', 'authenticated'),
  ('c4000004-0000-4000-8000-000000000004'::uuid, 'cw_save_outsider@test.dev', 'authenticated', 'authenticated')
on conflict (id) do nothing;

insert into public.workspaces (id, owner_id, name, slug)
values
  ('c4100001-0000-4000-8000-000000000001'::uuid, 'c4000001-0000-4000-8000-000000000001'::uuid, 'crosswalk save ws', 'crosswalk-save-ws'),
  ('c4100002-0000-4000-8000-000000000002'::uuid, 'c4000004-0000-4000-8000-000000000004'::uuid, 'crosswalk save other', 'crosswalk-save-other')
on conflict (id) do nothing;

insert into public.workspace_memberships (id, workspace_id, user_id)
values
  ('c4200001-0000-4000-8000-000000000001'::uuid, 'c4100001-0000-4000-8000-000000000001'::uuid, 'c4000001-0000-4000-8000-000000000001'::uuid),
  ('c4200002-0000-4000-8000-000000000002'::uuid, 'c4100001-0000-4000-8000-000000000001'::uuid, 'c4000002-0000-4000-8000-000000000002'::uuid),
  ('c4200003-0000-4000-8000-000000000003'::uuid, 'c4100001-0000-4000-8000-000000000001'::uuid, 'c4000003-0000-4000-8000-000000000003'::uuid),
  ('c4200004-0000-4000-8000-000000000004'::uuid, 'c4100002-0000-4000-8000-000000000002'::uuid, 'c4000004-0000-4000-8000-000000000004'::uuid)
on conflict (id) do nothing;

insert into public.user_profiles (id, user_id, workspace_id, membership_id, full_name, display_name)
values
  ('c4300001-0000-4000-8000-000000000001'::uuid, 'c4000001-0000-4000-8000-000000000001'::uuid, 'c4100001-0000-4000-8000-000000000001'::uuid, 'c4200001-0000-4000-8000-000000000001'::uuid, 'Owner', 'Owner'),
  ('c4300002-0000-4000-8000-000000000002'::uuid, 'c4000002-0000-4000-8000-000000000002'::uuid, 'c4100001-0000-4000-8000-000000000001'::uuid, 'c4200002-0000-4000-8000-000000000002'::uuid, 'Editor', 'Editor'),
  ('c4300003-0000-4000-8000-000000000003'::uuid, 'c4000003-0000-4000-8000-000000000003'::uuid, 'c4100001-0000-4000-8000-000000000001'::uuid, 'c4200003-0000-4000-8000-000000000003'::uuid, 'Viewer', 'Viewer'),
  ('c4300004-0000-4000-8000-000000000004'::uuid, 'c4000004-0000-4000-8000-000000000004'::uuid, 'c4100002-0000-4000-8000-000000000002'::uuid, 'c4200004-0000-4000-8000-000000000004'::uuid, 'Outsider', 'Outsider')
on conflict (id) do nothing;

-- The editor gets Global Editor and the viewer Global Viewer. The owner
-- owns the workspace and every dataset in it.
update public.workspace_memberships wm
set role_group_id = rg.id
from public.role_groups rg
where
  wm.workspace_id = 'c4100001-0000-4000-8000-000000000001'::uuid and
  wm.user_id <> 'c4000001-0000-4000-8000-000000000001'::uuid and
  rg.workspace_id = wm.workspace_id and
  rg.is_builtin and
  rg.name = case wm.user_id
    when 'c4000003-0000-4000-8000-000000000003'::uuid then 'Global Viewer'
    else 'Global Editor'
  end;

-- Two Kings months, Queens, restricted Bronx and Staten Island lists the
-- editor cannot view, and a dataset in another workspace.
insert into public.datasets (id, workspace_id, owner_id, owner_profile_id, name, source_type, is_restricted)
values
  ('c4450001-0000-4000-8000-000000000001'::uuid, 'c4100001-0000-4000-8000-000000000001'::uuid, 'c4000001-0000-4000-8000-000000000001'::uuid, 'c4300001-0000-4000-8000-000000000001'::uuid, 'Kings line list 2026-03', 'csv_file'::public.datasets__source_type, false),
  ('c4450002-0000-4000-8000-000000000002'::uuid, 'c4100001-0000-4000-8000-000000000001'::uuid, 'c4000001-0000-4000-8000-000000000001'::uuid, 'c4300001-0000-4000-8000-000000000001'::uuid, 'Kings line list 2026-04', 'csv_file'::public.datasets__source_type, false),
  ('c4450003-0000-4000-8000-000000000003'::uuid, 'c4100001-0000-4000-8000-000000000001'::uuid, 'c4000001-0000-4000-8000-000000000001'::uuid, 'c4300001-0000-4000-8000-000000000001'::uuid, 'Queens line list', 'csv_file'::public.datasets__source_type, false),
  ('c4450004-0000-4000-8000-000000000004'::uuid, 'c4100001-0000-4000-8000-000000000001'::uuid, 'c4000001-0000-4000-8000-000000000001'::uuid, 'c4300001-0000-4000-8000-000000000001'::uuid, 'Bronx line list', 'csv_file'::public.datasets__source_type, true),
  ('c4450005-0000-4000-8000-000000000005'::uuid, 'c4100002-0000-4000-8000-000000000002'::uuid, 'c4000004-0000-4000-8000-000000000004'::uuid, 'c4300004-0000-4000-8000-000000000004'::uuid, 'Other workspace list', 'csv_file'::public.datasets__source_type, false),
  ('c4450006-0000-4000-8000-000000000006'::uuid, 'c4100001-0000-4000-8000-000000000001'::uuid, 'c4000001-0000-4000-8000-000000000001'::uuid, 'c4300001-0000-4000-8000-000000000001'::uuid, 'Kings and Queens (combined)', 'virtual'::public.datasets__source_type, false),
  ('c4450007-0000-4000-8000-000000000007'::uuid, 'c4100001-0000-4000-8000-000000000001'::uuid, 'c4000001-0000-4000-8000-000000000001'::uuid, 'c4300001-0000-4000-8000-000000000001'::uuid, 'Another combined dataset', 'virtual'::public.datasets__source_type, false),
  ('c4450008-0000-4000-8000-000000000008'::uuid, 'c4100001-0000-4000-8000-000000000001'::uuid, 'c4000001-0000-4000-8000-000000000001'::uuid, 'c4300001-0000-4000-8000-000000000001'::uuid, 'Staten Island line list', 'csv_file'::public.datasets__source_type, true)
on conflict (id) do nothing;

insert into public.data_dictionaries (id, workspace_id, owner_id, owner_profile_id, name)
values
  ('c4400001-0000-4000-8000-000000000001'::uuid, 'c4100001-0000-4000-8000-000000000001'::uuid, 'c4000001-0000-4000-8000-000000000001'::uuid, 'c4300001-0000-4000-8000-000000000001'::uuid, 'NYS codes'),
  ('c4400002-0000-4000-8000-000000000002'::uuid, 'c4100002-0000-4000-8000-000000000002'::uuid, 'c4000004-0000-4000-8000-000000000004'::uuid, 'c4300004-0000-4000-8000-000000000004'::uuid, 'Other workspace codes');

insert into public.data_dictionaries__code_lists (id, workspace_id, dictionary_id, name, pairs)
values ('c4500001-0000-4000-8000-000000000001'::uuid, 'c4100001-0000-4000-8000-000000000001'::uuid, 'c4400001-0000-4000-8000-000000000001'::uuid, 'Sex (1/2/9)', '[{"code":"1","label":"Male","accepted_spellings":[],"is_missing":false}]'::jsonb);

insert into public.data_dictionaries__entries (id, workspace_id, dictionary_id, name, kind, position)
values
  ('c4600001-0000-4000-8000-000000000001'::uuid, 'c4100001-0000-4000-8000-000000000001'::uuid, 'c4400001-0000-4000-8000-000000000001'::uuid, 'sex', 'categorical', 0),
  ('c4600009-0000-4000-8000-000000000009'::uuid, 'c4100002-0000-4000-8000-000000000002'::uuid, 'c4400002-0000-4000-8000-000000000002'::uuid, 'sex', 'categorical', 0);

-- The crosswalk under test starts empty, last updated long ago, with a
-- combined dataset already (set here as the table owner, which the managed
-- column guard lets through). Another
-- crosswalk owns a layout, a column, and a mapping the first must not
-- take. A third starts empty and stays without layouts.
insert into public.crosswalks (id, workspace_id, owner_id, owner_profile_id, name, created_at, updated_at, output_dataset_id)
values
  ('c4700001-0000-4000-8000-000000000001'::uuid, 'c4100001-0000-4000-8000-000000000001'::uuid, 'c4000002-0000-4000-8000-000000000002'::uuid, 'c4300002-0000-4000-8000-000000000002'::uuid, 'Untitled crosswalk', '2020-01-01T00:00:00Z', '2020-01-01T00:00:00Z', 'c4450006-0000-4000-8000-000000000006'::uuid),
  ('c4700002-0000-4000-8000-000000000002'::uuid, 'c4100001-0000-4000-8000-000000000001'::uuid, 'c4000001-0000-4000-8000-000000000001'::uuid, 'c4300001-0000-4000-8000-000000000001'::uuid, 'Another crosswalk', now(), now(), 'c4450007-0000-4000-8000-000000000007'::uuid),
  ('c4700003-0000-4000-8000-000000000003'::uuid, 'c4100001-0000-4000-8000-000000000001'::uuid, 'c4000002-0000-4000-8000-000000000002'::uuid, 'c4300002-0000-4000-8000-000000000002'::uuid, 'Untitled crosswalk', now(), now(), null);

insert into public.crosswalks__layouts (id, workspace_id, crosswalk_id, signature, column_names, is_reference, status)
values ('c4710009-0000-4000-8000-000000000009'::uuid, 'c4100001-0000-4000-8000-000000000001'::uuid, 'c4700002-0000-4000-8000-000000000002'::uuid, 'l1.0000000000000009', array['id'], true, 'mapped');

insert into public.crosswalks__columns (id, workspace_id, crosswalk_id, name, position, data_type)
values ('c4720009-0000-4000-8000-000000000009'::uuid, 'c4100001-0000-4000-8000-000000000001'::uuid, 'c4700002-0000-4000-8000-000000000002'::uuid, 'id', 0, 'varchar');

insert into public.crosswalks__mappings (id, workspace_id, crosswalk_id, layout_id, column_id, fill, status)
values ('c4730009-0000-4000-8000-000000000009'::uuid, 'c4100001-0000-4000-8000-000000000001'::uuid, 'c4700002-0000-4000-8000-000000000002'::uuid, 'c4710009-0000-4000-8000-000000000009'::uuid, 'c4720009-0000-4000-8000-000000000009'::uuid, '{"version":1,"kind":"column","source_column":"id","convert":null,"code_list_id":null,"holds_labels":false}'::jsonb, 'confirmed');

select plan (96);

-- 1.
select has_function (
  'public',
  'rpc_crosswalks__save',
  array['uuid', 'jsonb', 'jsonb', 'jsonb', 'jsonb', 'jsonb']::name[],
  'the save takes the crosswalk, its settings, and its four sets'
);

-- Refusals. None of them changes anything.

-- 2.
select is (
  pg_temp.save (p_user_id => 'c4000003-0000-4000-8000-000000000003'::uuid),
  'crosswalk_editor_required',
  'a Data Sources viewer cannot save a crosswalk'
);
reset role;

-- 3.
select is (
  pg_temp.save (p_user_id => 'c4000004-0000-4000-8000-000000000004'::uuid),
  'crosswalk_editor_required',
  'a user outside the workspace cannot save a crosswalk'
);
reset role;

-- 4.
select is (
  pg_temp.save (p_crosswalk_id => 'c470ffff-0000-4000-8000-00000000ffff'::uuid),
  'crosswalk_editor_required',
  'a crosswalk that does not exist is refused like a forbidden one'
);
reset role;

-- 5.
select is (
  pg_temp.save (p_columns => '{}'::jsonb),
  'crosswalk_payload_invalid',
  'the columns must be an array'
);
reset role;

-- 6.
select is (
  pg_temp.save (p_columns => '["case_id"]'::jsonb),
  'crosswalk_payload_invalid',
  'every column must be an object'
);
reset role;

-- 7.
select is (
  pg_temp.save (p_settings => pg_temp.base_settings () || '{"codes_output_as":"both"}'::jsonb),
  'crosswalk_payload_invalid',
  'codes come out as labels or codes'
);
reset role;

-- 8.
select is (
  pg_temp.save (p_columns => jsonb_set(pg_temp.base_columns (), '{2,id}', '"c4720001-0000-4000-8000-000000000001"')),
  'crosswalk_payload_invalid',
  'a column id cannot appear twice'
);
reset role;

-- 9.
select is (
  pg_temp.save (p_mappings => jsonb_set(pg_temp.base_mappings (), '{1,confidence}', '2')),
  'crosswalk_payload_invalid',
  'a confidence is between 0 and 1'
);
reset role;

-- 10.
select is (
  pg_temp.save (p_settings => pg_temp.base_settings () || '{"name":"   "}'::jsonb),
  'crosswalk_name_required',
  'a crosswalk needs a name'
);
reset role;

-- 11.
select is (
  pg_temp.save (p_columns => jsonb_set(pg_temp.base_columns (), '{0,name}', '"  "')),
  'column_name_required',
  'every column needs a name'
);
reset role;

-- 12.
select is (
  pg_temp.save (p_columns => jsonb_set(pg_temp.base_columns (), '{2,name}', '" SEX "')),
  'column_names_not_unique',
  'two columns cannot share a name ignoring case and spaces'
);
reset role;

-- 13.
select is (
  pg_temp.save (p_columns => jsonb_set(pg_temp.base_columns (), '{2,name}', '"Source_Dataset"')),
  'column_names_not_unique',
  'no column is named like the source column while the crosswalk adds it'
);
reset role;

-- 14.
select is (
  pg_temp.save (p_layouts => jsonb_set(pg_temp.base_layouts (), '{0,is_reference}', 'false')),
  'reference_layout_required',
  'a crosswalk with layouts has a reference layout'
);
reset role;

-- 15.
select is (
  pg_temp.save (p_layouts => jsonb_set(jsonb_set(pg_temp.base_layouts (), '{2,is_reference}', 'true'), '{2,status}', '"mapped"')),
  'reference_layout_required',
  'a crosswalk has only one reference layout'
);
reset role;

-- 16.
select is (
  pg_temp.save (p_layouts => jsonb_set(pg_temp.base_layouts (), '{0,status}', '"review"')),
  'reference_layout_required',
  'the reference layout is mapped'
);
reset role;

-- 17.
select is (
  pg_temp.save (p_layouts => jsonb_set(pg_temp.base_layouts (), '{2,signature}', '"l1.0000000000000002"')),
  'layout_signatures_not_unique',
  'two layouts cannot share a signature'
);
reset role;

-- 18. The mapping that used the swapped layout follows it, so the only
-- thing wrong is that another crosswalk owns the layout.
select is (
  pg_temp.save (
    p_layouts => jsonb_set(pg_temp.base_layouts (), '{2,id}', '"c4710009-0000-4000-8000-000000000009"'),
    p_mappings => jsonb_set(pg_temp.base_mappings (), '{3,layout_id}', '"c4710009-0000-4000-8000-000000000009"')
  ),
  'item_not_in_crosswalk',
  'a layout of another crosswalk cannot be saved into this one'
);
reset role;

-- 19. The mapping that filled the swapped column follows it, so the only
-- thing wrong is that another crosswalk owns the column.
select is (
  pg_temp.save (
    p_columns => jsonb_set(pg_temp.base_columns (), '{2,id}', '"c4720009-0000-4000-8000-000000000009"'),
    p_mappings => jsonb_set(pg_temp.base_mappings (), '{4,column_id}', '"c4720009-0000-4000-8000-000000000009"')
  ),
  'item_not_in_crosswalk',
  'a column of another crosswalk cannot be saved into this one'
);
reset role;

-- 20.
select is (
  pg_temp.save (p_datasets => jsonb_set(pg_temp.base_datasets (), '{0,layout_id}', '"c471000f-0000-4000-8000-00000000000f"')),
  'item_not_in_crosswalk',
  'a dataset joins a layout saved with it'
);
reset role;

-- 21.
select is (
  pg_temp.save (p_mappings => jsonb_set(pg_temp.base_mappings (), '{0,column_id}', '"c472000f-0000-4000-8000-00000000000f"')),
  'item_not_in_crosswalk',
  'a mapping fills a column saved with it'
);
reset role;

-- 22.
select is (
  pg_temp.save (p_mappings => jsonb_set(pg_temp.base_mappings (), '{3,id}', '"c4730009-0000-4000-8000-000000000009"')),
  'item_not_in_crosswalk',
  'a mapping of another crosswalk cannot be saved into this one'
);
reset role;

-- 23.
select is (
  pg_temp.save (p_datasets => jsonb_set(pg_temp.base_datasets (), '{2,dataset_id}', '"c4450005-0000-4000-8000-000000000005"')),
  'dataset_not_readable',
  'a dataset in another workspace is refused'
);
reset role;

-- 24.
select is (
  pg_temp.save (p_datasets => jsonb_set(pg_temp.base_datasets (), '{2,dataset_id}', '"c445ffff-0000-4000-8000-00000000ffff"')),
  'dataset_not_readable',
  'a dataset that does not exist is refused like one the caller cannot view'
);
reset role;

-- 25.
select is (
  pg_temp.save (p_datasets => jsonb_set(pg_temp.base_datasets (), '{2,dataset_id}', '"c4450004-0000-4000-8000-000000000004"')),
  'dataset_not_readable',
  'a dataset the caller cannot view is refused'
);
reset role;

-- 26.
select is (
  pg_temp.save (p_columns => jsonb_set(pg_temp.base_columns (), '{1,entry_id}', '"c4600009-0000-4000-8000-000000000009"')),
  'entry_not_in_workspace',
  'a column cannot be governed by an entry from another workspace'
);
reset role;

-- 27.
select is (
  pg_temp.save (
    p_mappings => pg_temp.base_mappings () || '[{"id":"c473000a-0000-4000-8000-00000000000a","layout_id":"c4710001-0000-4000-8000-000000000001","column_id":"c4720001-0000-4000-8000-000000000001","fill":{"version":1,"kind":"empty"},"status":"confirmed","confidence":null,"reason":null}]'::jsonb
  ),
  'mappings_not_unique',
  'a layout fills a column once'
);
reset role;

-- 28.
select is (
  pg_temp.save (p_mappings => jsonb_set(pg_temp.base_mappings (), '{0,fill,version}', '2')),
  'fill_invalid',
  'a fill is version 1'
);
reset role;

-- 29.
select is (
  pg_temp.save (p_mappings => jsonb_set(pg_temp.base_mappings (), '{0,fill,kind}', '"lookup"')),
  'fill_invalid',
  'a fill has a known kind'
);
reset role;

-- 30.
select is (
  pg_temp.save (p_mappings => jsonb_set(pg_temp.base_mappings (), '{0,fill,source_column}', '"  "')),
  'fill_invalid',
  'a column fill names its source column'
);
reset role;

-- 31.
select is (
  pg_temp.save (p_mappings => jsonb_set(pg_temp.base_mappings (), '{0,fill}', '{"version":1,"kind":"constant","value":5}')),
  'fill_invalid',
  'a fixed value is text'
);
reset role;

-- 32.
select is (
  pg_temp.save (p_mappings => jsonb_set(pg_temp.base_mappings (), '{0,fill}', '{"version":1,"kind":"expression","sql":" "}')),
  'fill_invalid',
  'a Combine expression is not blank'
);
reset role;

-- A null set is refused, never read as empty. Refused saves are not
-- checked for leftovers: the error handler that returns the hint rolls
-- every write back, so such a check could not fail.

-- 33.
select is (
  pg_temp.save (p_columns => null::jsonb),
  'crosswalk_payload_invalid',
  'null columns are refused'
);
reset role;

-- 34.
select is (
  pg_temp.save (p_layouts => null::jsonb),
  'crosswalk_payload_invalid',
  'null layouts are refused'
);
reset role;

-- 35.
select is (
  pg_temp.save (p_datasets => null::jsonb),
  'crosswalk_payload_invalid',
  'null datasets are refused'
);
reset role;

-- 36.
select is (
  pg_temp.save (p_mappings => null::jsonb),
  'crosswalk_payload_invalid',
  'null mappings are refused'
);
reset role;

-- 37.
select is (
  pg_temp.save (p_datasets => jsonb_set(pg_temp.base_datasets (), '{2,dataset_id}', '"c4450006-0000-4000-8000-000000000006"')),
  'output_dataset_in_crosswalk',
  'the crosswalk''s own combined dataset cannot be one of the datasets it combines'
);
reset role;

-- 38.
select is (
  pg_temp.save (p_datasets => jsonb_set(pg_temp.base_datasets (), '{2,dataset_id}', '"c4450007-0000-4000-8000-000000000007"')),
  'output_dataset_in_crosswalk',
  'another crosswalk''s combined dataset cannot be combined either'
);
reset role;

-- 39.
select is (
  pg_temp.save (p_columns => jsonb_set(pg_temp.base_columns (), '{2,position}', '10001')),
  'crosswalk_payload_invalid',
  'a column position is at most 10000'
);
reset role;

-- 40.
select is (
  pg_temp.save (p_columns => jsonb_set(pg_temp.base_columns (), '{2,position}', '-1')),
  'crosswalk_payload_invalid',
  'a column position is not negative'
);
reset role;

-- 41.
select is (
  pg_temp.save (p_mappings => jsonb_set(pg_temp.base_mappings (), '{4,fill,convert}', '{"kind":"pad_text","length":0}')),
  'fill_invalid',
  'zero pads nothing'
);
reset role;

-- 42.
select is (
  pg_temp.save (p_mappings => jsonb_set(pg_temp.base_mappings (), '{4,fill,convert}', '{"kind":"pad_text","length":65}')),
  'fill_invalid',
  'a pad length is at most 64'
);
reset role;

-- 43.
select is (
  pg_temp.save (p_mappings => jsonb_set(pg_temp.base_mappings (), '{4,fill,convert}', '{"kind":"pad_text","length":"5"}')),
  'fill_invalid',
  'a pad length is a number'
);
reset role;

-- Saves that succeed.

-- 44. A first save before any dataset is added.
select is (
  pg_temp.save (
    p_settings => pg_temp.base_settings () || '{"name":"Empty for now","description":null}'::jsonb,
    p_columns => '[]'::jsonb,
    p_layouts => '[]'::jsonb,
    p_datasets => '[]'::jsonb,
    p_mappings => '[]'::jsonb,
    p_crosswalk_id => 'c4700003-0000-4000-8000-000000000003'::uuid
  ),
  'no error',
  'a crosswalk with no layouts yet saves'
);
reset role;

-- 45. Read in its own statement: the outer query of a statement does not
-- see writes made by a function it calls.
select is (
  format(
    'name=%s description=%s layouts=%s',
    (select name from public.crosswalks where id = 'c4700003-0000-4000-8000-000000000003'::uuid),
    (select description from public.crosswalks where id = 'c4700003-0000-4000-8000-000000000003'::uuid),
    (select count(*) from public.crosswalks__layouts where crosswalk_id = 'c4700003-0000-4000-8000-000000000003'::uuid)
  ),
  'name=Empty for now description= layouts=0',
  'the empty save wrote its settings'
);

-- 46.
select is (
  pg_temp.save (p_settings => pg_temp.base_settings () || '{"codes_output_as":"codes"}'::jsonb),
  'no error',
  'a Data Sources editor saves columns, layouts, memberships, and mappings'
);
reset role;

-- 47.
select is (
  format(
    'name=%s description=%s codes=%s source=%s columns=%s layouts=%s memberships=%s mappings=%s reference=%s entry=%s',
    (select name from public.crosswalks where id = 'c4700001-0000-4000-8000-000000000001'::uuid),
    (select description from public.crosswalks where id = 'c4700001-0000-4000-8000-000000000001'::uuid),
    (select codes_output_as from public.crosswalks where id = 'c4700001-0000-4000-8000-000000000001'::uuid),
    (select adds_source_column::text from public.crosswalks where id = 'c4700001-0000-4000-8000-000000000001'::uuid),
    (select count(*) from public.crosswalks__columns where crosswalk_id = 'c4700001-0000-4000-8000-000000000001'::uuid),
    (select count(*) from public.crosswalks__layouts where crosswalk_id = 'c4700001-0000-4000-8000-000000000001'::uuid),
    (select count(*) from public.crosswalks__datasets where crosswalk_id = 'c4700001-0000-4000-8000-000000000001'::uuid),
    (select count(*) from public.crosswalks__mappings where crosswalk_id = 'c4700001-0000-4000-8000-000000000001'::uuid),
    (select id from public.crosswalks__layouts where crosswalk_id = 'c4700001-0000-4000-8000-000000000001'::uuid and is_reference),
    (select entry_id from public.crosswalks__columns where id = 'c4720002-0000-4000-8000-000000000002'::uuid)
  ),
  'name=Kings and Queens description=Every borough line list on one layout. codes=codes source=true columns=3 layouts=3 memberships=3 mappings=5 reference=c4710001-0000-4000-8000-000000000001 entry=c4600001-0000-4000-8000-000000000001',
  'the save wrote the settings and every set'
);

-- 48.
select results_eq (
  $q$
    select fill, status::text, confidence, reason::text, layout_id, column_id
    from public.crosswalks__mappings
    where id = 'c4730002-0000-4000-8000-000000000002'::uuid
  $q$,
  $q$
    values (
      '{"version":1,"kind":"column","source_column":"CaseNo","convert":null,"code_list_id":null,"holds_labels":false}'::jsonb,
      'suggested',
      0.92::numeric,
      'name_and_type',
      'c4710002-0000-4000-8000-000000000002'::uuid,
      'c4720001-0000-4000-8000-000000000001'::uuid
    )
  $q$,
  'a mapping keeps its fill, status, confidence, and reason as sent'
);

-- 49.
select ok (
  (select updated_at > '2020-01-02T00:00:00Z'::timestamptz from public.crosswalks where id = 'c4700001-0000-4000-8000-000000000001'::uuid),
  'a save moves the crosswalk''s updated_at'
);

-- A membership the editor cannot see, added as the table owner the way an
-- admin's save would add it, and the memberships as they are now.
insert into public.crosswalks__datasets (workspace_id, crosswalk_id, dataset_id, layout_id)
values ('c4100001-0000-4000-8000-000000000001'::uuid, 'c4700001-0000-4000-8000-000000000001'::uuid, 'c4450004-0000-4000-8000-000000000004'::uuid, 'c4710002-0000-4000-8000-000000000002'::uuid);

create temporary table cw_memberships_before as
select id, dataset_id
from public.crosswalks__datasets
where crosswalk_id = 'c4700001-0000-4000-8000-000000000001'::uuid;

-- 50. A second save renames case_id, drops the third layout (its mapping
-- goes with it), moves Kings 2026-04 to the reference layout, and turns
-- one fill into a fixed value. It leaves out the Bronx membership, which
-- the editor cannot see.
select is (
  pg_temp.save (
    p_columns => jsonb_set(pg_temp.base_columns (), '{0,name}', '"case_number"'),
    p_layouts => jsonb_set(pg_temp.base_layouts () - 2, '{1,status}', '"review"'),
    p_datasets => jsonb_set(pg_temp.base_datasets (), '{1,layout_id}', '"c4710001-0000-4000-8000-000000000001"'),
    p_mappings => jsonb_set(
      jsonb_set(pg_temp.base_mappings () - 3, '{1,fill}', '{"version":1,"kind":"constant","value":"Kings"}'),
      '{1,status}',
      '"confirmed"'
    )
  ),
  'no error',
  'a second save renames a column, drops a layout, moves a dataset, and changes a fill'
);
reset role;

-- 51.
select is (
  format(
    'column=%s layouts=%s status=%s m4=%s m2=%s/%s',
    (select name from public.crosswalks__columns where id = 'c4720001-0000-4000-8000-000000000001'::uuid),
    (select count(*) from public.crosswalks__layouts where crosswalk_id = 'c4700001-0000-4000-8000-000000000001'::uuid),
    (select status from public.crosswalks__layouts where id = 'c4710002-0000-4000-8000-000000000002'::uuid),
    (select count(*) from public.crosswalks__mappings where id = 'c4730004-0000-4000-8000-000000000004'::uuid),
    (select fill ->> 'value' from public.crosswalks__mappings where id = 'c4730002-0000-4000-8000-000000000002'::uuid),
    (select status from public.crosswalks__mappings where id = 'c4730002-0000-4000-8000-000000000002'::uuid)
  ),
  'column=case_number layouts=2 status=review m4=0 m2=Kings/confirmed',
  'the column and the mapping kept their ids, and the dropped layout took its mapping'
);

-- 52.
select results_eq (
  $q$
    select d.dataset_id, d.layout_id, b.id is not null
    from public.crosswalks__datasets d
    left join cw_memberships_before b on b.id = d.id
    where d.crosswalk_id = 'c4700001-0000-4000-8000-000000000001'::uuid
    order by d.dataset_id
  $q$,
  $q$
    values
      ('c4450001-0000-4000-8000-000000000001'::uuid, 'c4710002-0000-4000-8000-000000000002'::uuid, true),
      ('c4450002-0000-4000-8000-000000000002'::uuid, 'c4710001-0000-4000-8000-000000000001'::uuid, true),
      ('c4450003-0000-4000-8000-000000000003'::uuid, 'c4710001-0000-4000-8000-000000000001'::uuid, true),
      ('c4450004-0000-4000-8000-000000000004'::uuid, 'c4710002-0000-4000-8000-000000000002'::uuid, true)
  $q$,
  'memberships keep their ids, the moved one changed layout, and the hidden one survived'
);

-- 53. The editor moves Kings 2026-03 to the reference layout, so layout
-- two is left holding only the Bronx dataset they cannot open, and leaves
-- layout two out. It is kept as stored, with its mappings.
select is (
  pg_temp.save (
    p_layouts => pg_temp.base_layouts () - 2 - 1,
    p_datasets => '[{"dataset_id":"c4450001-0000-4000-8000-000000000001","layout_id":"c4710001-0000-4000-8000-000000000001"},{"dataset_id":"c4450002-0000-4000-8000-000000000002","layout_id":"c4710001-0000-4000-8000-000000000001"},{"dataset_id":"c4450003-0000-4000-8000-000000000003","layout_id":"c4710001-0000-4000-8000-000000000001"}]'::jsonb,
    p_mappings => jsonb_build_array(pg_temp.base_mappings () -> 0)
  ),
  'no error',
  'a layout left holding only a dataset the caller cannot view is kept when the save leaves it out'
);
reset role;

-- 54.
select is (
  format(
    'layouts=%s status=%s bronx=%s kings_march=%s mappings=%s',
    (select count(*) from public.crosswalks__layouts where crosswalk_id = 'c4700001-0000-4000-8000-000000000001'::uuid),
    (select status from public.crosswalks__layouts where id = 'c4710002-0000-4000-8000-000000000002'::uuid),
    (select layout_id from public.crosswalks__datasets where crosswalk_id = 'c4700001-0000-4000-8000-000000000001'::uuid and dataset_id = 'c4450004-0000-4000-8000-000000000004'::uuid),
    (select layout_id from public.crosswalks__datasets where crosswalk_id = 'c4700001-0000-4000-8000-000000000001'::uuid and dataset_id = 'c4450001-0000-4000-8000-000000000001'::uuid),
    (select string_agg(id::text, ',' order by id) from public.crosswalks__mappings where layout_id = 'c4710002-0000-4000-8000-000000000002'::uuid)
  ),
  'layouts=2 status=review bronx=c4710002-0000-4000-8000-000000000002 kings_march=c4710001-0000-4000-8000-000000000001 mappings=c4730002-0000-4000-8000-000000000002,c4730003-0000-4000-8000-000000000003,c4730005-0000-4000-8000-000000000005',
  'the editor''s dataset moved, and the kept layout holds the hidden membership, its status, and its mappings'
);

-- The Bronx dataset's owner moves it onto the reference layout, the way
-- their own save would, so layout two is empty and the editor sees it
-- again in the saves below.
update public.crosswalks__datasets
set layout_id = 'c4710001-0000-4000-8000-000000000001'::uuid
where
  crosswalk_id = 'c4700001-0000-4000-8000-000000000001'::uuid and
  dataset_id = 'c4450004-0000-4000-8000-000000000004'::uuid;

-- Later saves, from the state above: layouts one (the reference, which
-- also holds the Bronx membership) and two (now empty), and columns
-- case_id, sex, and onset. Layout three comes back holding Kings 2026-03,
-- and the next save drops it again, moving that dataset to the reference
-- layout.

-- 55.
select is (
  pg_temp.save (
    p_datasets => '[{"dataset_id":"c4450001-0000-4000-8000-000000000001","layout_id":"c4710003-0000-4000-8000-000000000003"},{"dataset_id":"c4450002-0000-4000-8000-000000000002","layout_id":"c4710001-0000-4000-8000-000000000001"},{"dataset_id":"c4450003-0000-4000-8000-000000000003","layout_id":"c4710001-0000-4000-8000-000000000001"}]'::jsonb
  ),
  'no error',
  'a save adds a layout and moves a dataset onto it'
);
reset role;

create temporary table cw_membership_before_drop as
select id
from public.crosswalks__datasets
where
  crosswalk_id = 'c4700001-0000-4000-8000-000000000001'::uuid and
  dataset_id = 'c4450001-0000-4000-8000-000000000001'::uuid;

-- 56.
select is (
  pg_temp.save (
    p_layouts => pg_temp.base_layouts () - 2,
    p_datasets => '[{"dataset_id":"c4450001-0000-4000-8000-000000000001","layout_id":"c4710001-0000-4000-8000-000000000001"},{"dataset_id":"c4450002-0000-4000-8000-000000000002","layout_id":"c4710001-0000-4000-8000-000000000001"},{"dataset_id":"c4450003-0000-4000-8000-000000000003","layout_id":"c4710001-0000-4000-8000-000000000001"}]'::jsonb,
    p_mappings => pg_temp.base_mappings () - 3
  ),
  'no error',
  'a save drops a layout and moves its dataset to a kept layout'
);
reset role;

-- 57.
select is (
  format(
    'same_membership=%s layout=%s dropped_layout=%s',
    (select count(*) from cw_membership_before_drop b join public.crosswalks__datasets d on d.id = b.id),
    (select layout_id from public.crosswalks__datasets where crosswalk_id = 'c4700001-0000-4000-8000-000000000001'::uuid and dataset_id = 'c4450001-0000-4000-8000-000000000001'::uuid),
    (select count(*) from public.crosswalks__layouts where id = 'c4710003-0000-4000-8000-000000000003'::uuid)
  ),
  'same_membership=1 layout=c4710001-0000-4000-8000-000000000001 dropped_layout=0',
  'the moved dataset kept its membership when its old layout was dropped in the same save'
);

-- 58. Queens is left out of the memberships, and the editor can view it, so
-- its membership is deleted. The Bronx one, which the editor cannot view,
-- stays.
select is (
  pg_temp.save (
    p_layouts => pg_temp.base_layouts () - 2,
    p_datasets => '[{"dataset_id":"c4450001-0000-4000-8000-000000000001","layout_id":"c4710001-0000-4000-8000-000000000001"},{"dataset_id":"c4450002-0000-4000-8000-000000000002","layout_id":"c4710001-0000-4000-8000-000000000001"}]'::jsonb,
    p_mappings => pg_temp.base_mappings () - 3
  ),
  'no error',
  'a save leaves a viewable membership out'
);
reset role;

-- 59.
select is (
  (select string_agg(dataset_id::text, ',' order by dataset_id) from public.crosswalks__datasets where crosswalk_id = 'c4700001-0000-4000-8000-000000000001'::uuid),
  'c4450001-0000-4000-8000-000000000001,c4450002-0000-4000-8000-000000000002,c4450004-0000-4000-8000-000000000004',
  'the viewable membership left out was deleted and the hidden one stayed'
);

-- 60. Onset is left out of the columns, and so is its mapping.
select is (
  pg_temp.save (
    p_columns => pg_temp.base_columns () - 2,
    p_layouts => pg_temp.base_layouts () - 2,
    p_datasets => '[{"dataset_id":"c4450001-0000-4000-8000-000000000001","layout_id":"c4710001-0000-4000-8000-000000000001"},{"dataset_id":"c4450002-0000-4000-8000-000000000002","layout_id":"c4710001-0000-4000-8000-000000000001"}]'::jsonb,
    p_mappings => pg_temp.base_mappings () - 3 - 3
  ),
  'no error',
  'a save leaves a column out'
);
reset role;

-- 61.
select is (
  format(
    'columns=%s onset=%s onset_mapping=%s',
    (select count(*) from public.crosswalks__columns where crosswalk_id = 'c4700001-0000-4000-8000-000000000001'::uuid),
    (select count(*) from public.crosswalks__columns where id = 'c4720003-0000-4000-8000-000000000003'::uuid),
    (select count(*) from public.crosswalks__mappings where id = 'c4730005-0000-4000-8000-000000000005'::uuid)
  ),
  'columns=2 onset=0 onset_mapping=0',
  'the column left out was deleted with its mapping'
);

-- 62. Two columns swap names in one save.
select is (
  pg_temp.save (
    p_columns => jsonb_set(jsonb_set(pg_temp.base_columns () - 2, '{0,name}', '"sex"'), '{1,name}', '"case_id"'),
    p_layouts => pg_temp.base_layouts () - 2,
    p_datasets => '[{"dataset_id":"c4450001-0000-4000-8000-000000000001","layout_id":"c4710001-0000-4000-8000-000000000001"},{"dataset_id":"c4450002-0000-4000-8000-000000000002","layout_id":"c4710001-0000-4000-8000-000000000001"}]'::jsonb,
    p_mappings => pg_temp.base_mappings () - 3 - 3
  ),
  'no error',
  'a save swaps the names of two columns'
);
reset role;

-- 63.
select is (
  format(
    'first=%s second=%s',
    (select name from public.crosswalks__columns where id = 'c4720001-0000-4000-8000-000000000001'::uuid),
    (select name from public.crosswalks__columns where id = 'c4720002-0000-4000-8000-000000000002'::uuid)
  ),
  'first=sex second=case_id',
  'each column kept its id and took the other''s name'
);

-- 64. The reference moves from layout one to layout two.
select is (
  pg_temp.save (
    p_columns => pg_temp.base_columns () - 2,
    p_layouts => jsonb_set(
      jsonb_set(
        jsonb_set(jsonb_set(pg_temp.base_layouts () - 2, '{0,is_reference}', 'false'), '{0,status}', '"to_do"'),
        '{1,is_reference}',
        'true'
      ),
      '{1,status}',
      '"mapped"'
    ),
    p_datasets => '[{"dataset_id":"c4450001-0000-4000-8000-000000000001","layout_id":"c4710001-0000-4000-8000-000000000001"},{"dataset_id":"c4450002-0000-4000-8000-000000000002","layout_id":"c4710001-0000-4000-8000-000000000001"}]'::jsonb,
    p_mappings => pg_temp.base_mappings () - 3 - 3
  ),
  'no error',
  'a save moves the reference to another layout'
);
reset role;

-- 65.
select is (
  (select string_agg(id::text || ':' || is_reference::text || ':' || status::text, ',' order by id) from public.crosswalks__layouts where crosswalk_id = 'c4700001-0000-4000-8000-000000000001'::uuid),
  'c4710001-0000-4000-8000-000000000001:false:to_do,c4710002-0000-4000-8000-000000000002:true:mapped',
  'layout two is the only reference, and layout one is no longer mapped'
);

-- 66. A column at the highest position, and a pad of the longest length.
select is (
  pg_temp.save (
    p_columns => jsonb_set(pg_temp.base_columns () - 2, '{1,position}', '10000'),
    p_layouts => jsonb_set(
      jsonb_set(
        jsonb_set(jsonb_set(pg_temp.base_layouts () - 2, '{0,is_reference}', 'false'), '{0,status}', '"to_do"'),
        '{1,is_reference}',
        'true'
      ),
      '{1,status}',
      '"mapped"'
    ),
    p_datasets => '[{"dataset_id":"c4450001-0000-4000-8000-000000000001","layout_id":"c4710001-0000-4000-8000-000000000001"},{"dataset_id":"c4450002-0000-4000-8000-000000000002","layout_id":"c4710001-0000-4000-8000-000000000001"}]'::jsonb,
    p_mappings => jsonb_set(pg_temp.base_mappings () - 3 - 3, '{2,fill,convert}', '{"kind":"pad_text","length":64}')
  ),
  'no error',
  'a column at position 10000 and a pad of 64 are accepted'
);
reset role;

-- Hidden layouts. Two more crosswalks, written as the table owner the way
-- the owner's own saves would leave them. In "Hidden layouts" the editor
-- sees the reference (Queens), a Kings 2026-03 layout, and a layout Kings
-- 2026-04 shares with the restricted Staten Island list. A fourth layout
-- holds only the restricted Bronx list, so the editor cannot see it. It
-- and its mappings were last updated long ago, so any write would show.
-- In "Hidden reference" the reference itself holds only Staten Island.
insert into public.crosswalks (id, workspace_id, owner_id, owner_profile_id, name)
values
  ('c4700004-0000-4000-8000-000000000004'::uuid, 'c4100001-0000-4000-8000-000000000001'::uuid, 'c4000002-0000-4000-8000-000000000002'::uuid, 'c4300002-0000-4000-8000-000000000002'::uuid, 'Hidden layouts'),
  ('c4700005-0000-4000-8000-000000000005'::uuid, 'c4100001-0000-4000-8000-000000000001'::uuid, 'c4000002-0000-4000-8000-000000000002'::uuid, 'c4300002-0000-4000-8000-000000000002'::uuid, 'Hidden reference');

insert into public.crosswalks__columns (id, workspace_id, crosswalk_id, name, position, data_type, entry_id)
values
  ('c4720011-0000-4000-8000-000000000011'::uuid, 'c4100001-0000-4000-8000-000000000001'::uuid, 'c4700004-0000-4000-8000-000000000004'::uuid, 'case_id', 0, 'varchar', null),
  ('c4720012-0000-4000-8000-000000000012'::uuid, 'c4100001-0000-4000-8000-000000000001'::uuid, 'c4700004-0000-4000-8000-000000000004'::uuid, 'sex', 1, 'varchar', 'c4600001-0000-4000-8000-000000000001'::uuid),
  ('c4720013-0000-4000-8000-000000000013'::uuid, 'c4100001-0000-4000-8000-000000000001'::uuid, 'c4700004-0000-4000-8000-000000000004'::uuid, 'onset', 2, 'date', null),
  ('c4720021-0000-4000-8000-000000000021'::uuid, 'c4100001-0000-4000-8000-000000000001'::uuid, 'c4700005-0000-4000-8000-000000000005'::uuid, 'case_id', 0, 'varchar', null);

insert into public.crosswalks__layouts (id, workspace_id, crosswalk_id, signature, column_names, is_reference, status, updated_at)
values
  ('c4710011-0000-4000-8000-000000000011'::uuid, 'c4100001-0000-4000-8000-000000000001'::uuid, 'c4700004-0000-4000-8000-000000000004'::uuid, 'l1.0000000000000011', array['case_id', 'sex', 'onset'], true, 'mapped', default),
  ('c4710012-0000-4000-8000-000000000012'::uuid, 'c4100001-0000-4000-8000-000000000001'::uuid, 'c4700004-0000-4000-8000-000000000004'::uuid, 'l1.0000000000000012', array['BX_CASE', 'BX_SEX'], false, 'review', '2020-01-01T00:00:00Z'),
  ('c4710013-0000-4000-8000-000000000013'::uuid, 'c4100001-0000-4000-8000-000000000001'::uuid, 'c4700004-0000-4000-8000-000000000004'::uuid, 'l1.0000000000000013', array['CaseNo', 'GENDER'], false, 'to_do', default),
  ('c4710014-0000-4000-8000-000000000014'::uuid, 'c4100001-0000-4000-8000-000000000001'::uuid, 'c4700004-0000-4000-8000-000000000004'::uuid, 'l1.0000000000000014', array['caseno', 'gender'], false, 'to_do', default),
  ('c4710021-0000-4000-8000-000000000021'::uuid, 'c4100001-0000-4000-8000-000000000001'::uuid, 'c4700005-0000-4000-8000-000000000005'::uuid, 'l1.0000000000000021', array['STATEN_CASE'], true, 'mapped', default),
  ('c4710022-0000-4000-8000-000000000022'::uuid, 'c4100001-0000-4000-8000-000000000001'::uuid, 'c4700005-0000-4000-8000-000000000005'::uuid, 'l1.0000000000000022', array['case_id'], false, 'to_do', default);

insert into public.crosswalks__datasets (workspace_id, crosswalk_id, dataset_id, layout_id)
values
  ('c4100001-0000-4000-8000-000000000001'::uuid, 'c4700004-0000-4000-8000-000000000004'::uuid, 'c4450003-0000-4000-8000-000000000003'::uuid, 'c4710011-0000-4000-8000-000000000011'::uuid),
  ('c4100001-0000-4000-8000-000000000001'::uuid, 'c4700004-0000-4000-8000-000000000004'::uuid, 'c4450004-0000-4000-8000-000000000004'::uuid, 'c4710012-0000-4000-8000-000000000012'::uuid),
  ('c4100001-0000-4000-8000-000000000001'::uuid, 'c4700004-0000-4000-8000-000000000004'::uuid, 'c4450001-0000-4000-8000-000000000001'::uuid, 'c4710013-0000-4000-8000-000000000013'::uuid),
  ('c4100001-0000-4000-8000-000000000001'::uuid, 'c4700004-0000-4000-8000-000000000004'::uuid, 'c4450002-0000-4000-8000-000000000002'::uuid, 'c4710014-0000-4000-8000-000000000014'::uuid),
  ('c4100001-0000-4000-8000-000000000001'::uuid, 'c4700004-0000-4000-8000-000000000004'::uuid, 'c4450008-0000-4000-8000-000000000008'::uuid, 'c4710014-0000-4000-8000-000000000014'::uuid),
  ('c4100001-0000-4000-8000-000000000001'::uuid, 'c4700005-0000-4000-8000-000000000005'::uuid, 'c4450008-0000-4000-8000-000000000008'::uuid, 'c4710021-0000-4000-8000-000000000021'::uuid),
  ('c4100001-0000-4000-8000-000000000001'::uuid, 'c4700005-0000-4000-8000-000000000005'::uuid, 'c4450003-0000-4000-8000-000000000003'::uuid, 'c4710022-0000-4000-8000-000000000022'::uuid);

insert into public.crosswalks__mappings (id, workspace_id, crosswalk_id, layout_id, column_id, fill, status, confidence, reason, updated_at)
values
  ('c4730011-0000-4000-8000-000000000011'::uuid, 'c4100001-0000-4000-8000-000000000001'::uuid, 'c4700004-0000-4000-8000-000000000004'::uuid, 'c4710011-0000-4000-8000-000000000011'::uuid, 'c4720011-0000-4000-8000-000000000011'::uuid, '{"version":1,"kind":"column","source_column":"case_id","convert":null,"code_list_id":null,"holds_labels":false}'::jsonb, 'confirmed', null, null, default),
  ('c4730012-0000-4000-8000-000000000012'::uuid, 'c4100001-0000-4000-8000-000000000001'::uuid, 'c4700004-0000-4000-8000-000000000004'::uuid, 'c4710012-0000-4000-8000-000000000012'::uuid, 'c4720011-0000-4000-8000-000000000011'::uuid, '{"version":1,"kind":"column","source_column":"BX_CASE","convert":null,"code_list_id":null,"holds_labels":false}'::jsonb, 'confirmed', null, null, '2020-01-01T00:00:00Z'),
  ('c4730013-0000-4000-8000-000000000013'::uuid, 'c4100001-0000-4000-8000-000000000001'::uuid, 'c4700004-0000-4000-8000-000000000004'::uuid, 'c4710012-0000-4000-8000-000000000012'::uuid, 'c4720012-0000-4000-8000-000000000012'::uuid, '{"version":1,"kind":"column","source_column":"BX_SEX","convert":null,"code_list_id":"c4500001-0000-4000-8000-000000000001","holds_labels":false}'::jsonb, 'confirmed', null, null, '2020-01-01T00:00:00Z'),
  ('c4730014-0000-4000-8000-000000000014'::uuid, 'c4100001-0000-4000-8000-000000000001'::uuid, 'c4700004-0000-4000-8000-000000000004'::uuid, 'c4710013-0000-4000-8000-000000000013'::uuid, 'c4720011-0000-4000-8000-000000000011'::uuid, '{"version":1,"kind":"column","source_column":"CaseNo","convert":null,"code_list_id":null,"holds_labels":false}'::jsonb, 'suggested', 0.9, 'name_and_type', default),
  ('c4730015-0000-4000-8000-000000000015'::uuid, 'c4100001-0000-4000-8000-000000000001'::uuid, 'c4700004-0000-4000-8000-000000000004'::uuid, 'c4710014-0000-4000-8000-000000000014'::uuid, 'c4720011-0000-4000-8000-000000000011'::uuid, '{"version":1,"kind":"column","source_column":"caseno","convert":null,"code_list_id":null,"holds_labels":false}'::jsonb, 'suggested', 0.8, 'similar_layout', default),
  ('c4730021-0000-4000-8000-000000000021'::uuid, 'c4100001-0000-4000-8000-000000000001'::uuid, 'c4700005-0000-4000-8000-000000000005'::uuid, 'c4710021-0000-4000-8000-000000000021'::uuid, 'c4720021-0000-4000-8000-000000000021'::uuid, '{"version":1,"kind":"column","source_column":"STATEN_CASE","convert":null,"code_list_id":null,"holds_labels":false}'::jsonb, 'confirmed', null, null, default),
  ('c4730022-0000-4000-8000-000000000022'::uuid, 'c4100001-0000-4000-8000-000000000001'::uuid, 'c4700005-0000-4000-8000-000000000005'::uuid, 'c4710022-0000-4000-8000-000000000022'::uuid, 'c4720021-0000-4000-8000-000000000021'::uuid, '{"version":1,"kind":"column","source_column":"case_id","convert":null,"code_list_id":null,"holds_labels":false}'::jsonb, 'suggested', 0.95, 'name_and_type', default);

-- Payloads for "Hidden layouts", as the editor's browser would send them:
-- index 0 the reference, 1 the Kings 2026-03 layout, 2 the shared layout.
create function pg_temp.hidden_columns () returns jsonb language sql as $$
  select '[
    {"id":"c4720011-0000-4000-8000-000000000011","name":"case_id","position":0,"data_type":"varchar","entry_id":null},
    {"id":"c4720012-0000-4000-8000-000000000012","name":"sex","position":1,"data_type":"varchar","entry_id":"c4600001-0000-4000-8000-000000000001"},
    {"id":"c4720013-0000-4000-8000-000000000013","name":"onset","position":2,"data_type":"date","entry_id":null}
  ]'::jsonb;
$$;

create function pg_temp.hidden_layouts () returns jsonb language sql as $$
  select '[
    {"id":"c4710011-0000-4000-8000-000000000011","signature":"l1.0000000000000011","column_names":["case_id","sex","onset"],"is_reference":true,"status":"mapped"},
    {"id":"c4710013-0000-4000-8000-000000000013","signature":"l1.0000000000000013","column_names":["CaseNo","GENDER"],"is_reference":false,"status":"to_do"},
    {"id":"c4710014-0000-4000-8000-000000000014","signature":"l1.0000000000000014","column_names":["caseno","gender"],"is_reference":false,"status":"to_do"}
  ]'::jsonb;
$$;

create function pg_temp.hidden_datasets () returns jsonb language sql as $$
  select '[
    {"dataset_id":"c4450003-0000-4000-8000-000000000003","layout_id":"c4710011-0000-4000-8000-000000000011"},
    {"dataset_id":"c4450001-0000-4000-8000-000000000001","layout_id":"c4710013-0000-4000-8000-000000000013"},
    {"dataset_id":"c4450002-0000-4000-8000-000000000002","layout_id":"c4710014-0000-4000-8000-000000000014"}
  ]'::jsonb;
$$;

create function pg_temp.hidden_mappings () returns jsonb language sql as $$
  select '[
    {"id":"c4730011-0000-4000-8000-000000000011","layout_id":"c4710011-0000-4000-8000-000000000011","column_id":"c4720011-0000-4000-8000-000000000011","fill":{"version":1,"kind":"column","source_column":"case_id","convert":null,"code_list_id":null,"holds_labels":false},"status":"confirmed","confidence":null,"reason":null},
    {"id":"c4730014-0000-4000-8000-000000000014","layout_id":"c4710013-0000-4000-8000-000000000013","column_id":"c4720011-0000-4000-8000-000000000011","fill":{"version":1,"kind":"column","source_column":"CaseNo","convert":null,"code_list_id":null,"holds_labels":false},"status":"suggested","confidence":0.9,"reason":"name_and_type"},
    {"id":"c4730015-0000-4000-8000-000000000015","layout_id":"c4710014-0000-4000-8000-000000000014","column_id":"c4720011-0000-4000-8000-000000000011","fill":{"version":1,"kind":"column","source_column":"caseno","convert":null,"code_list_id":null,"holds_labels":false},"status":"suggested","confidence":0.8,"reason":"similar_layout"}
  ]'::jsonb;
$$;

-- Saves "Hidden layouts", by default as the editor with the payload above.
create function pg_temp.save_hidden (
  p_columns jsonb default pg_temp.hidden_columns (),
  p_layouts jsonb default pg_temp.hidden_layouts (),
  p_datasets jsonb default pg_temp.hidden_datasets (),
  p_mappings jsonb default pg_temp.hidden_mappings (),
  p_user_id uuid default 'c4000002-0000-4000-8000-000000000002'::uuid
) returns text language sql as $$
  select pg_temp.save (
    p_settings => pg_temp.base_settings () || '{"name":"Hidden layouts"}'::jsonb,
    p_columns => p_columns,
    p_layouts => p_layouts,
    p_datasets => p_datasets,
    p_mappings => p_mappings,
    p_user_id => p_user_id,
    p_crosswalk_id => 'c4700004-0000-4000-8000-000000000004'::uuid
  );
$$;

-- Saves "Hidden reference" as the editor: the Queens layout, its one
-- mapping, and the given reference flag on it.
create function pg_temp.save_hidden_reference (p_is_reference boolean) returns text language sql as $$
  select pg_temp.save (
    p_settings => pg_temp.base_settings () || '{"name":"Hidden reference"}'::jsonb,
    p_columns => '[{"id":"c4720021-0000-4000-8000-000000000021","name":"case_id","position":0,"data_type":"varchar","entry_id":null}]'::jsonb,
    p_layouts => jsonb_build_array(jsonb_build_object(
      'id', 'c4710022-0000-4000-8000-000000000022',
      'signature', 'l1.0000000000000022',
      'column_names', jsonb_build_array('case_id'),
      'is_reference', p_is_reference,
      'status', case when p_is_reference then 'mapped' else 'to_do' end
    )),
    p_datasets => '[{"dataset_id":"c4450003-0000-4000-8000-000000000003","layout_id":"c4710022-0000-4000-8000-000000000022"}]'::jsonb,
    p_mappings => '[{"id":"c4730022-0000-4000-8000-000000000022","layout_id":"c4710022-0000-4000-8000-000000000022","column_id":"c4720021-0000-4000-8000-000000000021","fill":{"version":1,"kind":"column","source_column":"case_id","convert":null,"code_list_id":null,"holds_labels":false},"status":"suggested","confidence":0.95,"reason":"name_and_type"}]'::jsonb,
    p_crosswalk_id => 'c4700005-0000-4000-8000-000000000005'::uuid
  );
$$;

-- The hidden layout, its mappings, and its membership as they are now.
create temporary table cw_hidden_layout_before as
select signature, column_names, is_reference, status::text as status, updated_at
from public.crosswalks__layouts
where id = 'c4710012-0000-4000-8000-000000000012'::uuid;

create temporary table cw_hidden_mappings_before as
select id, column_id, fill, status::text as status, updated_at
from public.crosswalks__mappings
where layout_id = 'c4710012-0000-4000-8000-000000000012'::uuid;

create temporary table cw_hidden_membership_before as
select id, layout_id
from public.crosswalks__datasets
where
  crosswalk_id = 'c4700004-0000-4000-8000-000000000004'::uuid and
  dataset_id = 'c4450004-0000-4000-8000-000000000004'::uuid;

-- 67.
select is (
  pg_temp.save_hidden (),
  'no error',
  'an editor saves a crosswalk that leaves out a layout holding only a dataset they cannot open'
);
reset role;

-- 68.
select results_eq (
  $q$
    select signature, column_names, is_reference, status::text, updated_at
    from public.crosswalks__layouts
    where id = 'c4710012-0000-4000-8000-000000000012'::uuid
  $q$,
  $q$ select signature, column_names, is_reference, status, updated_at from cw_hidden_layout_before $q$,
  'the hidden layout keeps its signature, columns, reference flag, status, and updated_at'
);

-- 69.
select results_eq (
  $q$
    select id, column_id, fill, status::text, updated_at
    from public.crosswalks__mappings
    where layout_id = 'c4710012-0000-4000-8000-000000000012'::uuid
    order by id
  $q$,
  $q$ select * from cw_hidden_mappings_before order by id $q$,
  'the hidden layout''s mappings keep their ids, columns, fills, statuses, and updated_at'
);

-- 70.
select results_eq (
  $q$
    select id, layout_id
    from public.crosswalks__datasets
    where
      crosswalk_id = 'c4700004-0000-4000-8000-000000000004'::uuid and
      dataset_id = 'c4450004-0000-4000-8000-000000000004'::uuid
  $q$,
  $q$ select * from cw_hidden_membership_before $q$,
  'the hidden membership keeps its id and layout'
);

-- 71.
select is (
  pg_temp.save_hidden (
    p_layouts => jsonb_set(
      jsonb_set(pg_temp.hidden_layouts (), '{1,signature}', '"l1.0000000000000014"'),
      '{2,signature}',
      '"l1.0000000000000013"'
    )
  ),
  'no error',
  'a save swaps the signatures of two layouts the editor can see'
);
reset role;

-- 72.
select ok (
  (
    select signature = 'l1.0000000000000012' and updated_at = '2020-01-01T00:00:00Z'::timestamptz
    from public.crosswalks__layouts
    where id = 'c4710012-0000-4000-8000-000000000012'::uuid
  ),
  'the swap neither parks nor touches the hidden layout'
);

-- 73.
select is (
  pg_temp.save_hidden (
    p_layouts => pg_temp.hidden_layouts () || '[{"id":"c4710012-0000-4000-8000-000000000012","signature":"l1.0000000000000012","column_names":["BX_CASE","BX_SEX"],"is_reference":false,"status":"review"}]'::jsonb
  ),
  'dataset_not_readable',
  'a save cannot name a layout the editor cannot see'
);
reset role;

-- 74.
select is (
  pg_temp.save_hidden (
    p_mappings => pg_temp.hidden_mappings () || '[{"id":"c4730012-0000-4000-8000-000000000012","layout_id":"c4710013-0000-4000-8000-000000000013","column_id":"c4720013-0000-4000-8000-000000000013","fill":{"version":1,"kind":"empty"},"status":"confirmed","confidence":null,"reason":null}]'::jsonb
  ),
  'dataset_not_readable',
  'a save cannot reuse the id of a hidden layout''s mapping'
);
reset role;

-- 75.
select is (
  pg_temp.save_hidden (
    p_layouts => pg_temp.hidden_layouts () || '[{"id":"c4710019-0000-4000-8000-000000000019","signature":"l1.0000000000000012","column_names":["bx_case","bx_sex"],"is_reference":false,"status":"to_do"}]'::jsonb
  ),
  'layout_used_by_unreadable_dataset',
  'a new layout cannot take the signature of a layout the editor cannot see'
);
reset role;

-- 76.
select is (
  pg_temp.save_hidden (
    p_layouts => jsonb_set(
      jsonb_set(
        jsonb_set(jsonb_set(pg_temp.hidden_layouts (), '{0,is_reference}', 'false'), '{0,status}', '"to_do"'),
        '{1,is_reference}',
        'true'
      ),
      '{1,status}',
      '"mapped"'
    )
  ),
  'crosswalk_has_hidden_layouts',
  'the reference cannot move while a layout is hidden'
);
reset role;

-- 77.
select is (
  pg_temp.save_hidden (p_columns => pg_temp.hidden_columns () - 0, p_mappings => '[]'::jsonb),
  'crosswalk_has_hidden_layouts',
  'a column a hidden layout fills cannot be removed'
);
reset role;

-- 78.
select is (
  pg_temp.save_hidden (p_columns => jsonb_set(pg_temp.hidden_columns (), '{1,entry_id}', 'null')),
  'crosswalk_has_hidden_layouts',
  'the entry of a column a hidden layout translates through a code list cannot change'
);
reset role;

select is (
  pg_temp.save_hidden (
    p_columns => jsonb_set(pg_temp.hidden_columns (), '{0,entry_id}', '"c4600001-0000-4000-8000-000000000001"')
  ),
  'crosswalk_has_hidden_layouts',
  'a column filled by a hidden layout cannot acquire an entry even without a code list'
);
reset role;

-- 79.
select is (
  pg_temp.save_hidden (
    p_columns => jsonb_set(pg_temp.hidden_columns (), '{0,name}', '"case_number"') || '[{"id":"c4720014-0000-4000-8000-000000000014","name":"county","position":3,"data_type":"varchar","entry_id":null}]'::jsonb
  ),
  'no error',
  'columns can be renamed and added while a layout is hidden'
);
reset role;

-- 80.
select is (
  format(
    'name=%s hidden_columns=%s',
    (select name from public.crosswalks__columns where id = 'c4720011-0000-4000-8000-000000000011'::uuid),
    (select string_agg(column_id::text, ',' order by column_id) from public.crosswalks__mappings where layout_id = 'c4710012-0000-4000-8000-000000000012'::uuid)
  ),
  'name=case_number hidden_columns=c4720011-0000-4000-8000-000000000011,c4720012-0000-4000-8000-000000000012',
  'the hidden layout''s mappings keep their columns through the rename'
);

-- 81. The editor drops the Kings 2026-03 layout and moves that dataset to
-- the reference.
select is (
  pg_temp.save_hidden (
    p_layouts => pg_temp.hidden_layouts () - 1,
    p_datasets => '[
      {"dataset_id":"c4450003-0000-4000-8000-000000000003","layout_id":"c4710011-0000-4000-8000-000000000011"},
      {"dataset_id":"c4450001-0000-4000-8000-000000000001","layout_id":"c4710011-0000-4000-8000-000000000011"},
      {"dataset_id":"c4450002-0000-4000-8000-000000000002","layout_id":"c4710014-0000-4000-8000-000000000014"}
    ]'::jsonb,
    p_mappings => pg_temp.hidden_mappings () - 1
  ),
  'no error',
  'a save drops a layout the editor can see while a hidden one exists'
);
reset role;

-- 82.
select is (
  format(
    'kings_layout=%s kings_mapping=%s hidden_layout=%s',
    (select count(*) from public.crosswalks__layouts where id = 'c4710013-0000-4000-8000-000000000013'::uuid),
    (select count(*) from public.crosswalks__mappings where id = 'c4730014-0000-4000-8000-000000000014'::uuid),
    (select count(*) from public.crosswalks__layouts where id = 'c4710012-0000-4000-8000-000000000012'::uuid)
  ),
  'kings_layout=0 kings_mapping=0 hidden_layout=1',
  'the dropped layout went with its mapping, and the hidden one stayed'
);

-- 83. The editor removes Kings 2026-04, their only dataset in the layout it
-- shares with Staten Island, and so leaves that layout out. The layout is
-- kept for Staten Island, but Kings 2026-04 leaves the crosswalk.
select is (
  pg_temp.save_hidden (
    p_layouts => jsonb_build_array(pg_temp.hidden_layouts () -> 0),
    p_datasets => '[
      {"dataset_id":"c4450003-0000-4000-8000-000000000003","layout_id":"c4710011-0000-4000-8000-000000000011"},
      {"dataset_id":"c4450001-0000-4000-8000-000000000001","layout_id":"c4710011-0000-4000-8000-000000000011"}
    ]'::jsonb,
    p_mappings => jsonb_build_array(pg_temp.hidden_mappings () -> 0)
  ),
  'no error',
  'an editor removes the one dataset they can open from a layout that also holds a hidden one'
);
reset role;

-- 84.
select is (
  format(
    'kings_membership=%s shared_layout=%s staten_membership_layout=%s shared_mapping=%s',
    (
      select count(*)
      from public.crosswalks__datasets
      where
        crosswalk_id = 'c4700004-0000-4000-8000-000000000004'::uuid and
        dataset_id = 'c4450002-0000-4000-8000-000000000002'::uuid
    ),
    (select count(*) from public.crosswalks__layouts where id = 'c4710014-0000-4000-8000-000000000014'::uuid),
    (
      select layout_id
      from public.crosswalks__datasets
      where
        crosswalk_id = 'c4700004-0000-4000-8000-000000000004'::uuid and
        dataset_id = 'c4450008-0000-4000-8000-000000000008'::uuid
    ),
    (select count(*) from public.crosswalks__mappings where id = 'c4730015-0000-4000-8000-000000000015'::uuid)
  ),
  'kings_membership=0 shared_layout=1 staten_membership_layout=c4710014-0000-4000-8000-000000000014 shared_mapping=1',
  'the removed dataset leaves, and the kept layout stays with Staten Island and its mapping'
);

-- 85. The owner sees the Bronx layout and sends it whole, and drops the
-- shared layout.
select is (
  pg_temp.save_hidden (
    p_layouts => jsonb_build_array(
      pg_temp.hidden_layouts () -> 0,
      '{"id":"c4710012-0000-4000-8000-000000000012","signature":"l1.0000000000000012","column_names":["BX_CASE","BX_SEX"],"is_reference":false,"status":"review"}'::jsonb
    ),
    p_datasets => '[
      {"dataset_id":"c4450003-0000-4000-8000-000000000003","layout_id":"c4710011-0000-4000-8000-000000000011"},
      {"dataset_id":"c4450001-0000-4000-8000-000000000001","layout_id":"c4710011-0000-4000-8000-000000000011"},
      {"dataset_id":"c4450004-0000-4000-8000-000000000004","layout_id":"c4710012-0000-4000-8000-000000000012"}
    ]'::jsonb,
    p_mappings => jsonb_build_array(pg_temp.hidden_mappings () -> 0) || '[
      {"id":"c4730012-0000-4000-8000-000000000012","layout_id":"c4710012-0000-4000-8000-000000000012","column_id":"c4720011-0000-4000-8000-000000000011","fill":{"version":1,"kind":"column","source_column":"BX_CASE","convert":null,"code_list_id":null,"holds_labels":false},"status":"confirmed","confidence":null,"reason":null},
      {"id":"c4730013-0000-4000-8000-000000000013","layout_id":"c4710012-0000-4000-8000-000000000012","column_id":"c4720012-0000-4000-8000-000000000012","fill":{"version":1,"kind":"column","source_column":"BX_SEX","convert":null,"code_list_id":"c4500001-0000-4000-8000-000000000001","holds_labels":false},"status":"confirmed","confidence":null,"reason":null}
    ]'::jsonb,
    p_user_id => 'c4000001-0000-4000-8000-000000000001'::uuid
  ),
  'no error',
  'the owner, who can open every dataset, saves the crosswalk without the shared layout'
);
reset role;

-- 86.
select is (
  format(
    'shared_layout=%s shared_mapping=%s datasets=%s',
    (select count(*) from public.crosswalks__layouts where id = 'c4710014-0000-4000-8000-000000000014'::uuid),
    (select count(*) from public.crosswalks__mappings where id = 'c4730015-0000-4000-8000-000000000015'::uuid),
    (select string_agg(dataset_id::text, ',' order by dataset_id) from public.crosswalks__datasets where crosswalk_id = 'c4700004-0000-4000-8000-000000000004'::uuid)
  ),
  'shared_layout=0 shared_mapping=0 datasets=c4450001-0000-4000-8000-000000000001,c4450003-0000-4000-8000-000000000003,c4450004-0000-4000-8000-000000000004',
  'nothing is kept for a caller who sees every dataset'
);

-- 87.
select is (
  pg_temp.save_hidden_reference (false),
  'no error',
  'a save with no reference succeeds when the reference is hidden'
);
reset role;

-- 88.
select is (
  format(
    'reference=%s mapping=%s',
    (select id from public.crosswalks__layouts where crosswalk_id = 'c4700005-0000-4000-8000-000000000005'::uuid and is_reference),
    (select count(*) from public.crosswalks__mappings where id = 'c4730021-0000-4000-8000-000000000021'::uuid)
  ),
  'reference=c4710021-0000-4000-8000-000000000021 mapping=1',
  'the hidden reference stays the reference, with its mapping'
);

-- 89.
select is (
  pg_temp.save_hidden_reference (true),
  'crosswalk_has_hidden_layouts',
  'a visible layout cannot become a second reference beside a hidden one'
);
reset role;

-- The empty crosswalk from test 44 gets two layouts, the first the
-- reference.
insert into public.crosswalks__layouts (id, workspace_id, crosswalk_id, signature, column_names, is_reference, status)
values
  ('c4710031-0000-4000-8000-000000000031'::uuid, 'c4100001-0000-4000-8000-000000000001'::uuid, 'c4700003-0000-4000-8000-000000000003'::uuid, 'l1.0000000000000031', array['zip'], true, 'mapped'),
  ('c4710032-0000-4000-8000-000000000032'::uuid, 'c4100001-0000-4000-8000-000000000001'::uuid, 'c4700003-0000-4000-8000-000000000003'::uuid, 'l1.0000000000000032', array['zip_code'], false, 'to_do');

-- 90.
select is (
  pg_temp.save (
    p_settings => pg_temp.base_settings () || '{"name":"Empty for now"}'::jsonb,
    p_columns => '[]'::jsonb,
    p_layouts => '[
      {"id":"c4710032-0000-4000-8000-000000000032","signature":"l1.0000000000000032","column_names":["zip_code"],"is_reference":true,"status":"mapped"},
      {"id":"c4710033-0000-4000-8000-000000000033","signature":"l1.0000000000000031","column_names":["zip"],"is_reference":false,"status":"to_do"}
    ]'::jsonb,
    p_datasets => '[]'::jsonb,
    p_mappings => '[]'::jsonb,
    p_crosswalk_id => 'c4700003-0000-4000-8000-000000000003'::uuid
  ),
  'no error',
  'a save drops the reference layout, makes another the reference, and gives a new layout the dropped one''s signature'
);
reset role;

-- 91.
select is (
  (select string_agg(id::text || ':' || signature || ':' || is_reference::text, ',' order by id) from public.crosswalks__layouts where crosswalk_id = 'c4700003-0000-4000-8000-000000000003'::uuid),
  'c4710032-0000-4000-8000-000000000032:l1.0000000000000032:true,c4710033-0000-4000-8000-000000000033:l1.0000000000000031:false',
  'the dropped reference is gone and its signature moved to the new layout'
);

-- The Bronx dataset is shared with the editor partway through their next
-- save of "Hidden layouts", after the kept layouts are read and before the
-- memberships are written, the way a share committed by another session
-- would land. A trigger on the first layout write stands in for that share.
create function public.cw_test_share_bronx_mid_save () returns trigger language plpgsql as $$
begin
  update public.datasets
  set is_restricted = false
  where id = 'c4450004-0000-4000-8000-000000000004'::uuid;

  return null;
end;
$$;

create trigger cw_test_share_bronx_mid_save
after update on public.crosswalks__layouts
for each statement
execute function public.cw_test_share_bronx_mid_save ();

-- 92. The editor sends only the reference, which holds both datasets they
-- can open, so the Bronx layout is kept.
select is (
  pg_temp.save_hidden (
    p_layouts => jsonb_build_array(pg_temp.hidden_layouts () -> 0),
    p_datasets => '[
      {"dataset_id":"c4450003-0000-4000-8000-000000000003","layout_id":"c4710011-0000-4000-8000-000000000011"},
      {"dataset_id":"c4450001-0000-4000-8000-000000000001","layout_id":"c4710011-0000-4000-8000-000000000011"}
    ]'::jsonb,
    p_mappings => jsonb_build_array(pg_temp.hidden_mappings () -> 0)
  ),
  'no error',
  'an editor saves while the dataset of a kept layout is shared with them'
);
reset role;

drop trigger cw_test_share_bronx_mid_save on public.crosswalks__layouts;

-- 93.
select is (
  format(
    'bronx_restricted=%s kept_layout=%s bronx_membership_layout=%s',
    (select is_restricted from public.datasets where id = 'c4450004-0000-4000-8000-000000000004'::uuid),
    (select count(*) from public.crosswalks__layouts where id = 'c4710012-0000-4000-8000-000000000012'::uuid),
    (
      select layout_id
      from public.crosswalks__datasets
      where
        crosswalk_id = 'c4700004-0000-4000-8000-000000000004'::uuid and
        dataset_id = 'c4450004-0000-4000-8000-000000000004'::uuid
    )
  ),
  'bronx_restricted=f kept_layout=1 bronx_membership_layout=c4710012-0000-4000-8000-000000000012',
  'a kept layout keeps its membership when its dataset is shared partway through the save'
);

-- 94.
select ok (
  not exists (
    select 1
    from unnest(array[
      'public.crosswalks__get_unreadable_dataset_ids(uuid)',
      'public.crosswalks__get_preserved_layout_ids(uuid, jsonb, uuid[])',
      'public.crosswalks__check_preserved_layouts(uuid, jsonb, jsonb, jsonb, uuid[])',
      'public.crosswalks__check_preserved_layout_edits(uuid, jsonb, jsonb, uuid[])',
      'public.crosswalks__check_reference_layout(jsonb, uuid[])',
      'public.crosswalks__check_datasets(uuid, jsonb, jsonb)',
      'public.crosswalks__write_layouts(uuid, uuid, jsonb, uuid[])',
      'public.crosswalks__write_datasets(uuid, uuid, jsonb, uuid[])',
      'public.crosswalks__delete_left_out_layouts(uuid, jsonb, uuid[])',
      'public.crosswalks__write_mappings(uuid, uuid, jsonb, jsonb)'
    ]) as f (signature)
    cross join unnest(array['anon', 'authenticated', 'service_role']) as r (role_name)
    where has_function_privilege(r.role_name, f.signature, 'execute')
  ),
  'no Data API role can call the save''s helpers directly'
);

-- Give the visible reference layout a second, restricted dataset. The
-- editor submits the layout as usual while removing its readable member.
insert into public.crosswalks__datasets (workspace_id, crosswalk_id, layout_id, dataset_id)
values ('c4100001-0000-4000-8000-000000000001', 'c4700004-0000-4000-8000-000000000004', 'c4710011-0000-4000-8000-000000000011', 'c4450008-0000-4000-8000-000000000008');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"c4000002-0000-4000-8000-000000000002","role":"authenticated"}', true);

select is (
  (
    select to_jsonb(result)
    from public.rpc_crosswalks__save (
      'c4700004-0000-4000-8000-000000000004'::uuid,
      '{"name":"Hidden layouts","description":null,"codes_output_as":"labels","adds_source_column":false}',
      pg_temp.hidden_columns (),
      jsonb_build_array(pg_temp.hidden_layouts () -> 0),
      '[]'::jsonb,
      jsonb_build_array(pg_temp.hidden_mappings () -> 0)
    ) as result
  ),
  '{"hidden_layout_count":1,"hidden_layout_ids":["c4710011-0000-4000-8000-000000000011"]}'::jsonb,
  'a save reports that its submitted reference layout became hidden'
);
reset role;

select * from finish ();

rollback;
