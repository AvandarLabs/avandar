\set ON_ERROR_STOP on

begin;

set search_path to extensions, public;

insert into auth.users (id, email, aud, role)
values
  ('e2400001-0000-4000-8000-000000000001', 'e240_person1@test.dev', 'authenticated', 'authenticated'),
  ('e2400002-0000-4000-8000-000000000002', 'e240_person2@test.dev', 'authenticated', 'authenticated'),
  ('e2400003-0000-4000-8000-000000000003', 'e240_person3@test.dev', 'authenticated', 'authenticated'),
  ('e2400004-0000-4000-8000-000000000004', 'e240_person4@test.dev', 'authenticated', 'authenticated'),
  ('e2400005-0000-4000-8000-000000000005', 'e240_person5@test.dev', 'authenticated', 'authenticated'),
  ('e2400006-0000-4000-8000-000000000006', 'e240_person6@test.dev', 'authenticated', 'authenticated');

insert into public.workspaces (id, owner_id, name, slug)
values
  ('e2401001-0000-4000-8000-000000000001', 'e2400001-0000-4000-8000-000000000001', 'Publish settings workspace', 'e240-publish-settings'),
  ('e2401002-0000-4000-8000-000000000002', 'e2400004-0000-4000-8000-000000000004', 'Other workspace', 'e240-other');

insert into public.workspace_memberships (id, workspace_id, user_id)
values
  ('e2402001-0000-4000-8000-000000000001', 'e2401001-0000-4000-8000-000000000001', 'e2400001-0000-4000-8000-000000000001'),
  ('e2402002-0000-4000-8000-000000000002', 'e2401001-0000-4000-8000-000000000001', 'e2400002-0000-4000-8000-000000000002'),
  ('e2402003-0000-4000-8000-000000000003', 'e2401001-0000-4000-8000-000000000001', 'e2400003-0000-4000-8000-000000000003'),
  ('e2402004-0000-4000-8000-000000000004', 'e2401002-0000-4000-8000-000000000002', 'e2400004-0000-4000-8000-000000000004'),
  ('e2402005-0000-4000-8000-000000000005', 'e2401001-0000-4000-8000-000000000001', 'e2400005-0000-4000-8000-000000000005'),
  ('e2402006-0000-4000-8000-000000000006', 'e2401001-0000-4000-8000-000000000001', 'e2400006-0000-4000-8000-000000000006');

insert into public.user_profiles (id, user_id, workspace_id, membership_id, full_name, display_name)
values
  ('e2403001-0000-4000-8000-000000000001', 'e2400001-0000-4000-8000-000000000001', 'e2401001-0000-4000-8000-000000000001', 'e2402001-0000-4000-8000-000000000001', 'Person 1', 'Person 1'),
  ('e2403002-0000-4000-8000-000000000002', 'e2400002-0000-4000-8000-000000000002', 'e2401001-0000-4000-8000-000000000001', 'e2402002-0000-4000-8000-000000000002', 'Person 2', 'Person 2'),
  ('e2403003-0000-4000-8000-000000000003', 'e2400003-0000-4000-8000-000000000003', 'e2401001-0000-4000-8000-000000000001', 'e2402003-0000-4000-8000-000000000003', 'Person 3', 'Person 3'),
  ('e2403004-0000-4000-8000-000000000004', 'e2400004-0000-4000-8000-000000000004', 'e2401002-0000-4000-8000-000000000002', 'e2402004-0000-4000-8000-000000000004', 'Person 4', 'Person 4'),
  ('e2403005-0000-4000-8000-000000000005', 'e2400005-0000-4000-8000-000000000005', 'e2401001-0000-4000-8000-000000000001', 'e2402005-0000-4000-8000-000000000005', 'Person 5', 'Person 5'),
  ('e2403006-0000-4000-8000-000000000006', 'e2400006-0000-4000-8000-000000000006', 'e2401001-0000-4000-8000-000000000001', 'e2402006-0000-4000-8000-000000000006', 'Person 6', 'Person 6');

update public.workspace_memberships wm
set role_group_id = rg.id
from public.role_groups rg
where
  wm.workspace_id = 'e2401001-0000-4000-8000-000000000001' and
  wm.user_id in (
    'e2400001-0000-4000-8000-000000000001',
    'e2400002-0000-4000-8000-000000000002',
    'e2400003-0000-4000-8000-000000000003'
  ) and
  rg.workspace_id = wm.workspace_id and
  rg.is_builtin and
  rg.name = case wm.user_id
    when 'e2400002-0000-4000-8000-000000000002'::uuid then 'Global Viewer'
    else 'Global Editor'
  end;

insert into public.role_groups (id, workspace_id, name, is_builtin)
values
  ('e2406005-0000-4000-8000-000000000005', 'e2401001-0000-4000-8000-000000000001', 'Publishing admin', 'false'),
  ('e2406006-0000-4000-8000-000000000006', 'e2401001-0000-4000-8000-000000000001', 'Workspace editor', 'false');

insert into public.role_group_app_roles (role_group_id, app, role)
values
  ('e2406005-0000-4000-8000-000000000005', 'settings', 'admin'),
  ('e2406005-0000-4000-8000-000000000005', 'data_pages', 'admin'),
  ('e2406006-0000-4000-8000-000000000006', 'data_pages', 'editor');

update public.workspace_memberships set role_group_id = 'e2406005-0000-4000-8000-000000000005' where user_id = 'e2400005-0000-4000-8000-000000000005';

update public.workspace_memberships set role_group_id = 'e2406006-0000-4000-8000-000000000006' where user_id = 'e2400006-0000-4000-8000-000000000006';

insert into public.data_pages (id, workspace_id, owner_id, owner_profile_id, name, config, visibility, is_restricted, snapshot_revision)
values
  ('e2404001-0000-4000-8000-000000000001', 'e2401001-0000-4000-8000-000000000001', 'e2400001-0000-4000-8000-000000000001', 'e2403001-0000-4000-8000-000000000001', 'Page 1', '{}', 'workspace', 'false', 'e2407001-0000-4000-8000-000000000001'),
  ('e2404002-0000-4000-8000-000000000002', 'e2401001-0000-4000-8000-000000000001', 'e2400001-0000-4000-8000-000000000001', 'e2403001-0000-4000-8000-000000000001', 'Page 2', '{}', 'workspace', 'false', 'e2407002-0000-4000-8000-000000000002'),
  ('e2404003-0000-4000-8000-000000000003', 'e2401001-0000-4000-8000-000000000001', 'e2400001-0000-4000-8000-000000000001', 'e2403001-0000-4000-8000-000000000001', 'Page 3', '{}', 'workspace', 'false', 'e2407003-0000-4000-8000-000000000003');

insert into public.resource_shares (id, workspace_id, resource_type, resource_id, principal_type, principal_id, role)
values
  ('e2405001-0000-4000-8000-000000000001', 'e2401001-0000-4000-8000-000000000001', 'data_page', 'e2404001-0000-4000-8000-000000000001', 'user', 'e2400002-0000-4000-8000-000000000002', 'viewer'),
  ('e2405002-0000-4000-8000-000000000002', 'e2401001-0000-4000-8000-000000000001', 'data_page', 'e2404001-0000-4000-8000-000000000001', 'user', 'e2400003-0000-4000-8000-000000000003', 'editor'),
  ('e2405003-0000-4000-8000-000000000003', 'e2401001-0000-4000-8000-000000000001', 'data_page', 'e2404003-0000-4000-8000-000000000003', 'user', 'e2400003-0000-4000-8000-000000000003', 'editor');

select plan(28);

-- Settings exist before the role checks so each read has a row to find.
insert into public.data_pages__publish_settings (data_page_id, settings)
values (
  'e2404001-0000-4000-8000-000000000001'::uuid,
  '{"version": 1, "slices": {"A-b_C": {"mode": "custom", "columns": ["County Name"], "rowFilters": []}}}'::jsonb
);


-- The owner can read and save choices for their pages.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"e2400001-0000-4000-8000-000000000001","role":"authenticated"}', true);
select isnt_empty(
  'select 1 from public.data_pages__publish_settings',
  'the owner reads the settings'
);
select results_eq(
  $$with changed as (
      update public.data_pages__publish_settings set settings = settings returning 1)
    select count(*)::int from changed$$,
  array[1], 'the owner changes the settings'
);
select lives_ok(
  $$insert into public.data_pages__publish_settings (data_page_id, settings)
    values ('e2404002-0000-4000-8000-000000000002', '{"version": 1, "slices": {}}')$$,
  'the owner adds settings to a page'
);
reset role;
delete from public.data_pages__publish_settings
where data_page_id = 'e2404002-0000-4000-8000-000000000002';

-- The editor.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"e2400003-0000-4000-8000-000000000003","role":"authenticated"}', true);
select is(
  (select settings -> 'slices' ? 'A-b_C' from public.data_pages__publish_settings),
  true,
  'an editor reads the settings with every key as it was written'
);
select lives_ok(
  $$update public.data_pages__publish_settings
    set settings = '{"version": 1, "slices": {}}'::jsonb
    where data_page_id = 'e2404001-0000-4000-8000-000000000001'$$,
  'an editor changes the settings'
);
select throws_ok(
  $$update public.data_pages__publish_settings
    set data_page_id = 'e2404002-0000-4000-8000-000000000002'$$,
  '42501', null, 'an editor cannot move settings to another page'
);
select throws_ok(
  $$delete from public.data_pages__publish_settings$$,
  '42501', null, 'an editor cannot delete the settings'
);

select lives_ok(
  $$insert into public.data_pages__publish_settings (data_page_id, settings)
    values ('e2404003-0000-4000-8000-000000000003', '{"version": 1, "slices": {}}')$$,
  'an editor adds settings to a shared page'
);

-- Viewer.
select set_config('request.jwt.claims', '{"sub":"e2400002-0000-4000-8000-000000000002","role":"authenticated"}', true);
select is_empty(
  'select 1 from public.data_pages__publish_settings',
  'a viewer of the page cannot read its settings'
);
select results_eq(
  $$with changed as (
      update public.data_pages__publish_settings
      set settings = '{"version": 1, "slices": {}}'::jsonb returning 1)
    select count(*)::int from changed$$,
  array[0], 'a viewer of the page cannot change its settings'
);

select throws_ok(
  $$insert into public.data_pages__publish_settings (data_page_id, settings)
    values ('e2404002-0000-4000-8000-000000000002', '{"version": 1, "slices": {}}')$$,
  '42501', null, 'a viewer cannot add settings'
);
select throws_ok(
  'delete from public.data_pages__publish_settings',
  '42501', null, 'a viewer cannot delete settings'
);

-- Other workspace.
select set_config('request.jwt.claims', '{"sub":"e2400004-0000-4000-8000-000000000004","role":"authenticated"}', true);
select is_empty(
  'select 1 from public.data_pages__publish_settings',
  'someone in another workspace cannot read the settings'
);
select throws_ok(
  $$insert into public.data_pages__publish_settings (data_page_id, settings)
    values ('e2404002-0000-4000-8000-000000000002', '{"version": 1, "slices": {}}')$$,
  '42501', null, 'someone in another workspace cannot add settings to a page'
);
select results_eq(
  $$with changed as (
      update public.data_pages__publish_settings
      set settings = '{"version": 1, "slices": {}}'::jsonb returning 1)
    select count(*)::int from changed$$,
  array[0], 'someone in another workspace cannot change the settings'
);
select throws_ok(
  $$delete from public.data_pages__publish_settings$$,
  '42501', null, 'someone in another workspace cannot delete the settings'
);

-- Workspace admin.
select set_config('request.jwt.claims', '{"sub":"e2400005-0000-4000-8000-000000000005","role":"authenticated"}', true);
select isnt_empty(
  'select 1 from public.data_pages__publish_settings',
  'a workspace admin who can edit the page reads the settings'
);

select results_eq(
  $$with changed as (
      update public.data_pages__publish_settings set settings = settings returning 1)
    select count(*)::int from changed$$,
  array[2], 'a workspace admin changes the settings'
);

-- Has the editor role in the workspace, but nobody shared this page with them
select set_config('request.jwt.claims', '{"sub":"e2400006-0000-4000-8000-000000000006","role":"authenticated"}', true);
select is_empty(
  'select 1 from public.data_pages__publish_settings',
  'an editor in the workspace cannot read the settings of a page they cannot open'
);
select results_eq(
  $$with changed as (
      update public.data_pages__publish_settings
      set settings = '{"version": 1, "slices": {}}'::jsonb returning 1)
    select count(*)::int from changed$$,
  array[0],
  'an editor in the workspace cannot change the settings of a page they cannot open'
);
select throws_ok(
  $$insert into public.data_pages__publish_settings (data_page_id, settings)
    values ('e2404002-0000-4000-8000-000000000002', '{"version": 1, "slices": {}}')$$,
  '42501', null,
  'an editor in the workspace cannot add settings to a page they cannot open'
);

reset role;
insert into public.data_pages (id, workspace_id, owner_id, owner_profile_id, name, config, visibility, snapshot_revision)
values
  ('e2404004-0000-4000-8000-000000000004', 'e2401001-0000-4000-8000-000000000001', 'e2400001-0000-4000-8000-000000000001', 'e2403001-0000-4000-8000-000000000001', 'Public page', '{}', 'public', 'e2407004-0000-4000-8000-000000000004');

insert into public.data_pages__publish_settings (data_page_id, settings)
values
  ('e2404004-0000-4000-8000-000000000004', '{"version": 1, "slices": {}}');

set local role anon;
select throws_ok(
  'select 1 from public.data_pages__publish_settings',
  '42501', null, 'a visitor cannot read settings, also for a public page'
);

select throws_ok(
  $$insert into public.data_pages__publish_settings (data_page_id, settings)
    values ('e2404002-0000-4000-8000-000000000002', '{"version": 1, "slices": {}}')$$,
  '42501', null, 'a visitor cannot add settings'
);
select throws_ok(
  'update public.data_pages__publish_settings set settings = settings',
  '42501', null, 'a visitor cannot change settings'
);
select throws_ok(
  'delete from public.data_pages__publish_settings',
  '42501', null, 'a visitor cannot delete settings'
);

reset role;
select throws_ok(
  $$insert into public.data_pages__publish_settings (data_page_id, settings)
    values ('e2404002-0000-4000-8000-000000000002', '{"slices": {}}')$$,
  '23514', null, 'settings without a version are refused'
);
alter table public.data_pages__publish_settings
  disable trigger tr__data_pages__publish_settings__set_updated_at;
update public.data_pages__publish_settings set updated_at = '2020-01-01';
alter table public.data_pages__publish_settings
  enable trigger tr__data_pages__publish_settings__set_updated_at;
update public.data_pages__publish_settings set settings = settings;
select isnt(
  (select updated_at from public.data_pages__publish_settings limit 1),
  '2020-01-01'::timestamptz,
  'a change gives the settings a new updated_at'
);
delete from public.data_pages where id = 'e2404001-0000-4000-8000-000000000001';
select is_empty(
  $$select 1 from public.data_pages__publish_settings
    where data_page_id = 'e2404001-0000-4000-8000-000000000001'$$,
  'settings go away with their page'
);
select * from finish();
rollback;
