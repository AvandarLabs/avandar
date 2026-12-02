\set ON_ERROR_STOP on

/**
 * `rpc_crosswalks__count_hidden_layouts` tells a Data Sources editor how
 * many of the crosswalk's layouts hold only datasets they cannot view, the
 * layouts the crosswalk view never lists. It answers a count, never ids. A
 * viewer, an outsider, and a missing crosswalk all get one refusal, so the
 * function cannot probe for crosswalk ids.
 */
begin;

set search_path to extensions, public;

-- Asks as one user and returns the count, or the refusal's hint.
create function pg_temp.ask (p_user_id uuid, p_crosswalk_id uuid default 'c7700001-0000-4000-8000-000000000001'::uuid) returns text language plpgsql as $$
declare
  v_answer integer;
  v_hint text;
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p_user_id, 'role', 'authenticated')::text, true);
  set local role authenticated;
  v_answer := public.rpc_crosswalks__count_hidden_layouts (p_crosswalk_id);
  reset role;
  return v_answer::text;
exception
  when others then
    get stacked diagnostics v_hint = pg_exception_hint;
    return v_hint;
end;
$$;

insert into auth.users (id, email, aud, role)
values
  ('c7000001-0000-4000-8000-000000000001'::uuid, 'cw_hidden_count_owner@test.dev', 'authenticated', 'authenticated'),
  ('c7000002-0000-4000-8000-000000000002'::uuid, 'cw_hidden_count_editor@test.dev', 'authenticated', 'authenticated'),
  ('c7000003-0000-4000-8000-000000000003'::uuid, 'cw_hidden_count_viewer@test.dev', 'authenticated', 'authenticated'),
  ('c7000004-0000-4000-8000-000000000004'::uuid, 'cw_hidden_count_outsider@test.dev', 'authenticated', 'authenticated')
on conflict (id) do nothing;

insert into public.workspaces (id, owner_id, name, slug)
values
  ('c7100001-0000-4000-8000-000000000001'::uuid, 'c7000001-0000-4000-8000-000000000001'::uuid, 'crosswalk hidden count ws', 'crosswalk-hidden-count-ws'),
  ('c7100002-0000-4000-8000-000000000002'::uuid, 'c7000004-0000-4000-8000-000000000004'::uuid, 'crosswalk hidden count other', 'crosswalk-hidden-count-other')
on conflict (id) do nothing;

insert into public.workspace_memberships (id, workspace_id, user_id)
values
  ('c7200001-0000-4000-8000-000000000001'::uuid, 'c7100001-0000-4000-8000-000000000001'::uuid, 'c7000001-0000-4000-8000-000000000001'::uuid),
  ('c7200002-0000-4000-8000-000000000002'::uuid, 'c7100001-0000-4000-8000-000000000001'::uuid, 'c7000002-0000-4000-8000-000000000002'::uuid),
  ('c7200003-0000-4000-8000-000000000003'::uuid, 'c7100001-0000-4000-8000-000000000001'::uuid, 'c7000003-0000-4000-8000-000000000003'::uuid),
  ('c7200004-0000-4000-8000-000000000004'::uuid, 'c7100002-0000-4000-8000-000000000002'::uuid, 'c7000004-0000-4000-8000-000000000004'::uuid)
on conflict (id) do nothing;

insert into public.user_profiles (id, user_id, workspace_id, membership_id, full_name, display_name)
values
  ('c7300001-0000-4000-8000-000000000001'::uuid, 'c7000001-0000-4000-8000-000000000001'::uuid, 'c7100001-0000-4000-8000-000000000001'::uuid, 'c7200001-0000-4000-8000-000000000001'::uuid, 'Owner', 'Owner'),
  ('c7300002-0000-4000-8000-000000000002'::uuid, 'c7000002-0000-4000-8000-000000000002'::uuid, 'c7100001-0000-4000-8000-000000000001'::uuid, 'c7200002-0000-4000-8000-000000000002'::uuid, 'Editor', 'Editor'),
  ('c7300003-0000-4000-8000-000000000003'::uuid, 'c7000003-0000-4000-8000-000000000003'::uuid, 'c7100001-0000-4000-8000-000000000001'::uuid, 'c7200003-0000-4000-8000-000000000003'::uuid, 'Viewer', 'Viewer'),
  ('c7300004-0000-4000-8000-000000000004'::uuid, 'c7000004-0000-4000-8000-000000000004'::uuid, 'c7100002-0000-4000-8000-000000000002'::uuid, 'c7200004-0000-4000-8000-000000000004'::uuid, 'Outsider', 'Outsider')
on conflict (id) do nothing;

-- The editor gets Global Editor and the viewer Global Viewer. The owner
-- owns the workspace and every dataset in it.
update public.workspace_memberships wm
set role_group_id = rg.id
from public.role_groups rg
where
  wm.workspace_id = 'c7100001-0000-4000-8000-000000000001'::uuid and
  wm.user_id <> 'c7000001-0000-4000-8000-000000000001'::uuid and
  rg.workspace_id = wm.workspace_id and
  rg.is_builtin and
  rg.name = case wm.user_id
    when 'c7000003-0000-4000-8000-000000000003'::uuid then 'Global Viewer'
    else 'Global Editor'
  end;

-- Kings and Queens everyone can view; Bronx and Staten Island are
-- restricted and the editor cannot view them.
insert into public.datasets (id, workspace_id, owner_id, owner_profile_id, name, source_type, is_restricted)
values
  ('c7450001-0000-4000-8000-000000000001'::uuid, 'c7100001-0000-4000-8000-000000000001'::uuid, 'c7000001-0000-4000-8000-000000000001'::uuid, 'c7300001-0000-4000-8000-000000000001'::uuid, 'Kings line list', 'csv_file'::public.datasets__source_type, false),
  ('c7450002-0000-4000-8000-000000000002'::uuid, 'c7100001-0000-4000-8000-000000000001'::uuid, 'c7000001-0000-4000-8000-000000000001'::uuid, 'c7300001-0000-4000-8000-000000000001'::uuid, 'Bronx line list', 'csv_file'::public.datasets__source_type, true),
  ('c7450003-0000-4000-8000-000000000003'::uuid, 'c7100001-0000-4000-8000-000000000001'::uuid, 'c7000001-0000-4000-8000-000000000001'::uuid, 'c7300001-0000-4000-8000-000000000001'::uuid, 'Queens line list', 'csv_file'::public.datasets__source_type, false),
  ('c7450004-0000-4000-8000-000000000004'::uuid, 'c7100001-0000-4000-8000-000000000001'::uuid, 'c7000001-0000-4000-8000-000000000001'::uuid, 'c7300001-0000-4000-8000-000000000001'::uuid, 'Staten Island line list', 'csv_file'::public.datasets__source_type, true);

insert into public.crosswalks (id, workspace_id, owner_id, owner_profile_id, name)
values ('c7700001-0000-4000-8000-000000000001'::uuid, 'c7100001-0000-4000-8000-000000000001'::uuid, 'c7000001-0000-4000-8000-000000000001'::uuid, 'c7300001-0000-4000-8000-000000000001'::uuid, 'Four boroughs');

-- The reference holds Kings, one layout only Bronx, one Queens with Staten
-- Island, and one holds nothing. Only the Bronx layout is hidden.
insert into public.crosswalks__layouts (id, workspace_id, crosswalk_id, signature, column_names, is_reference, status)
values
  ('c7710001-0000-4000-8000-000000000001'::uuid, 'c7100001-0000-4000-8000-000000000001'::uuid, 'c7700001-0000-4000-8000-000000000001'::uuid, 'l1.00000000000000b1', array['case_id'], true, 'mapped'),
  ('c7710002-0000-4000-8000-000000000002'::uuid, 'c7100001-0000-4000-8000-000000000001'::uuid, 'c7700001-0000-4000-8000-000000000001'::uuid, 'l1.00000000000000b2', array['CaseNo'], false, 'to_do'),
  ('c7710003-0000-4000-8000-000000000003'::uuid, 'c7100001-0000-4000-8000-000000000001'::uuid, 'c7700001-0000-4000-8000-000000000001'::uuid, 'l1.00000000000000b3', array['case_number'], false, 'to_do'),
  ('c7710004-0000-4000-8000-000000000004'::uuid, 'c7100001-0000-4000-8000-000000000001'::uuid, 'c7700001-0000-4000-8000-000000000001'::uuid, 'l1.00000000000000b4', array['county'], false, 'to_do');

insert into public.crosswalks__datasets (workspace_id, crosswalk_id, dataset_id, layout_id)
values
  ('c7100001-0000-4000-8000-000000000001'::uuid, 'c7700001-0000-4000-8000-000000000001'::uuid, 'c7450001-0000-4000-8000-000000000001'::uuid, 'c7710001-0000-4000-8000-000000000001'::uuid),
  ('c7100001-0000-4000-8000-000000000001'::uuid, 'c7700001-0000-4000-8000-000000000001'::uuid, 'c7450002-0000-4000-8000-000000000002'::uuid, 'c7710002-0000-4000-8000-000000000002'::uuid),
  ('c7100001-0000-4000-8000-000000000001'::uuid, 'c7700001-0000-4000-8000-000000000001'::uuid, 'c7450003-0000-4000-8000-000000000003'::uuid, 'c7710003-0000-4000-8000-000000000003'::uuid),
  ('c7100001-0000-4000-8000-000000000001'::uuid, 'c7700001-0000-4000-8000-000000000001'::uuid, 'c7450004-0000-4000-8000-000000000004'::uuid, 'c7710003-0000-4000-8000-000000000003'::uuid);

-- A second crosswalk in the same workspace: a reference holding Kings and
-- its own layout holding only Bronx. Each crosswalk's count must leave out
-- the other's hidden layout.
insert into public.crosswalks (id, workspace_id, owner_id, owner_profile_id, name)
values ('c7700002-0000-4000-8000-000000000002'::uuid, 'c7100001-0000-4000-8000-000000000001'::uuid, 'c7000001-0000-4000-8000-000000000001'::uuid, 'c7300001-0000-4000-8000-000000000001'::uuid, 'Two boroughs');

insert into public.crosswalks__layouts (id, workspace_id, crosswalk_id, signature, column_names, is_reference, status)
values
  ('c7710021-0000-4000-8000-000000000021'::uuid, 'c7100001-0000-4000-8000-000000000001'::uuid, 'c7700002-0000-4000-8000-000000000002'::uuid, 'l1.00000000000000c1', array['case_id'], true, 'mapped'),
  ('c7710022-0000-4000-8000-000000000022'::uuid, 'c7100001-0000-4000-8000-000000000001'::uuid, 'c7700002-0000-4000-8000-000000000002'::uuid, 'l1.00000000000000c2', array['BX_CASE'], false, 'to_do');

insert into public.crosswalks__datasets (workspace_id, crosswalk_id, dataset_id, layout_id)
values
  ('c7100001-0000-4000-8000-000000000001'::uuid, 'c7700002-0000-4000-8000-000000000002'::uuid, 'c7450001-0000-4000-8000-000000000001'::uuid, 'c7710021-0000-4000-8000-000000000021'::uuid),
  ('c7100001-0000-4000-8000-000000000001'::uuid, 'c7700002-0000-4000-8000-000000000002'::uuid, 'c7450002-0000-4000-8000-000000000002'::uuid, 'c7710022-0000-4000-8000-000000000022'::uuid);

select plan (10);

-- 1.
select has_function (
  'public',
  'rpc_crosswalks__count_hidden_layouts',
  array['uuid']::name[],
  'the function takes the crosswalk'
);

-- 2.
select ok (
  has_function_privilege('authenticated', 'public.rpc_crosswalks__count_hidden_layouts(uuid)', 'execute') and
  not has_function_privilege('anon', 'public.rpc_crosswalks__count_hidden_layouts(uuid)', 'execute'),
  'signed-in users can call it and anonymous callers cannot'
);

-- 3.
select is (
  pg_temp.ask ('c7000002-0000-4000-8000-000000000002'::uuid),
  '1',
  'an editor is told how many layouts hold only datasets they cannot open'
);

-- 4.
select is (
  pg_temp.ask ('c7000001-0000-4000-8000-000000000001'::uuid),
  '0',
  'the owner can open every dataset, so nothing is hidden'
);

-- 5.
select is (
  pg_temp.ask ('c7000003-0000-4000-8000-000000000003'::uuid),
  'crosswalk_editor_required',
  'a Data Sources viewer is refused'
);

-- 6.
select is (
  pg_temp.ask ('c7000004-0000-4000-8000-000000000004'::uuid),
  'crosswalk_editor_required',
  'a user outside the workspace is refused'
);

-- 7.
select is (
  pg_temp.ask ('c7000001-0000-4000-8000-000000000001'::uuid, 'c770ffff-0000-4000-8000-00000000ffff'::uuid),
  'crosswalk_editor_required',
  'a crosswalk that does not exist is refused like a forbidden one'
);

-- 8. A question writes nothing, so it is declared stable.
select is (
  (select provolatile::text from pg_proc where proname = 'rpc_crosswalks__count_hidden_layouts'),
  's',
  'the function is stable, a read that writes nothing'
);

-- 9.
select is (
  pg_temp.ask ('c7000002-0000-4000-8000-000000000002'::uuid, 'c7700002-0000-4000-8000-000000000002'::uuid),
  '1',
  'an editor''s count for a second crosswalk counts only its own hidden layout'
);

-- 10.
select is (
  pg_temp.ask ('c7000002-0000-4000-8000-000000000002'::uuid),
  '1',
  'the first crosswalk''s count leaves out the second crosswalk''s hidden layout'
);

select * from finish ();

rollback;
