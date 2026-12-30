\set ON_ERROR_STOP on

begin;

set search_path to extensions, public;

insert into auth.users (id, email, aud, role)
values
  ('dd000001-0000-4000-8000-000000000001'::uuid, 'dd_owner@test.dev', 'authenticated', 'authenticated'),
  ('dd000002-0000-4000-8000-000000000002'::uuid, 'dd_admin@test.dev', 'authenticated', 'authenticated'),
  ('dd000003-0000-4000-8000-000000000003'::uuid, 'dd_viewer_share@test.dev', 'authenticated', 'authenticated'),
  ('dd000004-0000-4000-8000-000000000004'::uuid, 'dd_editor_share@test.dev', 'authenticated', 'authenticated'),
  ('dd000005-0000-4000-8000-000000000005'::uuid, 'dd_app_viewer@test.dev', 'authenticated', 'authenticated'),
  ('dd000006-0000-4000-8000-000000000006'::uuid, 'dd_app_admin@test.dev', 'authenticated', 'authenticated'),
  ('dd000008-0000-4000-8000-000000000008'::uuid, 'dd_app_editor@test.dev', 'authenticated', 'authenticated'),
  ('dd000009-0000-4000-8000-000000000009'::uuid, 'dd_other_workspace@test.dev', 'authenticated', 'authenticated');

insert into public.workspaces (id, owner_id, name, slug)
values (
  'dd001001-0000-4000-8000-000000000001'::uuid,
  'dd000001-0000-4000-8000-000000000001'::uuid,
  'dd workspace',
  'dd-draft-visibility-ws'
),
  ('dd001002-0000-4000-8000-000000000002'::uuid, 'dd000009-0000-4000-8000-000000000009'::uuid, 'dd other workspace', 'dd-other-workspace');

insert into public.role_groups (id, workspace_id, name, is_builtin)
values
  ('dd00cf01-0000-4000-8000-000000000001'::uuid, 'dd001001-0000-4000-8000-000000000001'::uuid, 'dd settings admins', false),
  ('dd00cf02-0000-4000-8000-000000000002'::uuid, 'dd001001-0000-4000-8000-000000000001'::uuid, 'dd app viewers', false),
  ('dd00cf03-0000-4000-8000-000000000003'::uuid, 'dd001001-0000-4000-8000-000000000001'::uuid, 'dd app admins', false),
  ('dd00cf08-0000-4000-8000-000000000008'::uuid, 'dd001001-0000-4000-8000-000000000001'::uuid, 'dd app editors', false);

insert into public.role_group_app_roles (role_group_id, app, role)
values
  ('dd00cf01-0000-4000-8000-000000000001'::uuid, 'settings'::public.app_type, 'admin'::public.role_level),
  ('dd00cf02-0000-4000-8000-000000000002'::uuid, 'data_pages'::public.app_type, 'viewer'::public.role_level),
  ('dd00cf03-0000-4000-8000-000000000003'::uuid, 'data_pages'::public.app_type, 'admin'::public.role_level),
  ('dd00cf08-0000-4000-8000-000000000008'::uuid, 'data_pages'::public.app_type, 'editor'::public.role_level);

insert into public.workspace_memberships (id, workspace_id, user_id, role_group_id)
values
  ('dd002001-0000-4000-8000-000000000001'::uuid, 'dd001001-0000-4000-8000-000000000001'::uuid, 'dd000001-0000-4000-8000-000000000001'::uuid, 'dd00cf02-0000-4000-8000-000000000002'::uuid),
  ('dd002002-0000-4000-8000-000000000002'::uuid, 'dd001001-0000-4000-8000-000000000001'::uuid, 'dd000002-0000-4000-8000-000000000002'::uuid, 'dd00cf01-0000-4000-8000-000000000001'::uuid),
  ('dd002003-0000-4000-8000-000000000003'::uuid, 'dd001001-0000-4000-8000-000000000001'::uuid, 'dd000003-0000-4000-8000-000000000003'::uuid, null),
  ('dd002004-0000-4000-8000-000000000004'::uuid, 'dd001001-0000-4000-8000-000000000001'::uuid, 'dd000004-0000-4000-8000-000000000004'::uuid, null),
  ('dd002005-0000-4000-8000-000000000005'::uuid, 'dd001001-0000-4000-8000-000000000001'::uuid, 'dd000005-0000-4000-8000-000000000005'::uuid, 'dd00cf02-0000-4000-8000-000000000002'::uuid),
  ('dd002006-0000-4000-8000-000000000006'::uuid, 'dd001001-0000-4000-8000-000000000001'::uuid, 'dd000006-0000-4000-8000-000000000006'::uuid, 'dd00cf03-0000-4000-8000-000000000003'::uuid),
  ('dd002008-0000-4000-8000-000000000008'::uuid, 'dd001001-0000-4000-8000-000000000001'::uuid, 'dd000008-0000-4000-8000-000000000008'::uuid, 'dd00cf08-0000-4000-8000-000000000008'::uuid),
  ('dd002009-0000-4000-8000-000000000009'::uuid, 'dd001002-0000-4000-8000-000000000002'::uuid, 'dd000009-0000-4000-8000-000000000009'::uuid, null);

insert into public.user_profiles (id, user_id, workspace_id, membership_id, full_name, display_name)
values
  ('dd003001-0000-4000-8000-000000000001'::uuid, 'dd000001-0000-4000-8000-000000000001'::uuid, 'dd001001-0000-4000-8000-000000000001'::uuid, 'dd002001-0000-4000-8000-000000000001'::uuid, 'DD Owner', 'DD Owner'),
  ('dd003002-0000-4000-8000-000000000002'::uuid, 'dd000002-0000-4000-8000-000000000002'::uuid, 'dd001001-0000-4000-8000-000000000001'::uuid, 'dd002002-0000-4000-8000-000000000002'::uuid, 'DD Admin', 'DD Admin'),
  ('dd003003-0000-4000-8000-000000000003'::uuid, 'dd000003-0000-4000-8000-000000000003'::uuid, 'dd001001-0000-4000-8000-000000000001'::uuid, 'dd002003-0000-4000-8000-000000000003'::uuid, 'DD Viewer Share', 'DD Viewer Share'),
  ('dd003004-0000-4000-8000-000000000004'::uuid, 'dd000004-0000-4000-8000-000000000004'::uuid, 'dd001001-0000-4000-8000-000000000001'::uuid, 'dd002004-0000-4000-8000-000000000004'::uuid, 'DD Editor Share', 'DD Editor Share'),
  ('dd003005-0000-4000-8000-000000000005'::uuid, 'dd000005-0000-4000-8000-000000000005'::uuid, 'dd001001-0000-4000-8000-000000000001'::uuid, 'dd002005-0000-4000-8000-000000000005'::uuid, 'DD App Viewer', 'DD App Viewer'),
  ('dd003006-0000-4000-8000-000000000006'::uuid, 'dd000006-0000-4000-8000-000000000006'::uuid, 'dd001001-0000-4000-8000-000000000001'::uuid, 'dd002006-0000-4000-8000-000000000006'::uuid, 'DD App Admin', 'DD App Admin'),
  ('dd003008-0000-4000-8000-000000000008'::uuid, 'dd000008-0000-4000-8000-000000000008'::uuid, 'dd001001-0000-4000-8000-000000000001'::uuid, 'dd002008-0000-4000-8000-000000000008'::uuid, 'DD App Editor', 'DD App Editor'),
  ('dd003009-0000-4000-8000-000000000009'::uuid, 'dd000009-0000-4000-8000-000000000009'::uuid, 'dd001002-0000-4000-8000-000000000002'::uuid, 'dd002009-0000-4000-8000-000000000009'::uuid, 'DD Other Workspace', 'DD Other Workspace');

insert into public.data_pages (
  id, workspace_id, owner_id, owner_profile_id, name, config, is_restricted,
  visibility, snapshot_revision
)
values
  ('dd005001-0000-4000-8000-000000000001'::uuid, 'dd001001-0000-4000-8000-000000000001'::uuid, 'dd000001-0000-4000-8000-000000000001'::uuid, 'dd003001-0000-4000-8000-000000000001'::uuid, 'dd draft viewer share', '{}'::jsonb, false, 'draft', null),
  ('dd005002-0000-4000-8000-000000000002'::uuid, 'dd001001-0000-4000-8000-000000000001'::uuid, 'dd000001-0000-4000-8000-000000000001'::uuid, 'dd003001-0000-4000-8000-000000000001'::uuid, 'dd draft editor share', '{"content": [], "root": {}}'::jsonb, false, 'draft', null),
  ('dd005005-0000-4000-8000-000000000005'::uuid, 'dd001001-0000-4000-8000-000000000001'::uuid, 'dd000001-0000-4000-8000-000000000001'::uuid, 'dd003001-0000-4000-8000-000000000001'::uuid, 'dd public', '{}'::jsonb, false, 'public', 'dd006005-0000-4000-8000-000000000005'::uuid);

insert into public.resource_shares (
  id, workspace_id, resource_type, resource_id, principal_type, principal_id, role
)
values
  ('dd004001-0000-4000-8000-000000000001'::uuid, 'dd001001-0000-4000-8000-000000000001'::uuid, 'data_page'::public.resource_type, 'dd005001-0000-4000-8000-000000000001'::uuid, 'user'::public.share_principal_type, 'dd000003-0000-4000-8000-000000000003'::uuid, 'viewer'::public.role_level),
  ('dd004002-0000-4000-8000-000000000002'::uuid, 'dd001001-0000-4000-8000-000000000001'::uuid, 'data_page'::public.resource_type, 'dd005002-0000-4000-8000-000000000002'::uuid, 'user'::public.share_principal_type, 'dd000004-0000-4000-8000-000000000004'::uuid, 'editor'::public.role_level);

insert into public.data_pages__drafts (data_page_id, document, revision)
values
  ('dd005001-0000-4000-8000-000000000001', '{"version": 1}', 1),
  ('dd005002-0000-4000-8000-000000000002', '{"version": 1}', 1),
  ('dd005005-0000-4000-8000-000000000005', '{"version": 1}', 1);

select plan(50);

-- What a change must carry. As the editor by share, on dd005002
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"dd000004-0000-4000-8000-000000000004"}', true);

select is(
  (select original_config from public.data_pages__drafts where data_page_id = 'dd005002-0000-4000-8000-000000000002'),
  '{"content": [], "root": {}}'::jsonb,
  'the first draft of an old page keeps its earlier content'
);
select lives_ok(
  $$update public.data_pages__drafts set document = '{"version": 1, "a": 1}', revision = 2
    where data_page_id = 'dd005002-0000-4000-8000-000000000002'$$,
  'the next revision is accepted'
);
select throws_ok(
  $$update public.data_pages__drafts set document = '{"version": 1, "a": 2}', revision = 2
    where data_page_id = 'dd005002-0000-4000-8000-000000000002'$$,
  '23514', 'This page was changed by someone else',
  'a change that started from an older revision is refused'
);
select throws_ok(
  $$update public.data_pages__drafts set document = '{"version": 1, "a": 2}'
    where data_page_id = 'dd005002-0000-4000-8000-000000000002'$$,
  '23514', 'This page was changed by someone else',
  'a change without a revision is refused'
);
select throws_ok(
  $$update public.data_pages__drafts set document = '[]', revision = 3
    where data_page_id = 'dd005002-0000-4000-8000-000000000002'$$,
  '22023', 'A page draft must be a JSON object',
  'only an object can be a draft'
);
update public.data_pages__drafts
set revision = 3, original_config = '{"forged": true}', updated_by = 'dd000001-0000-4000-8000-000000000001',
  updated_at = '2000-01-01'
where data_page_id = 'dd005002-0000-4000-8000-000000000002';
select results_eq(
  $$select original_config, updated_by, updated_at > now() - interval '1 minute'
    from public.data_pages__drafts where data_page_id = 'dd005002-0000-4000-8000-000000000002'$$,
  $$values ('{"content": [], "root": {}}'::jsonb, 'dd000004-0000-4000-8000-000000000004'::uuid, true)$$,
  'who saved, when, and the earlier content are not the caller''s to choose'
);
select throws_ok(
  $$delete from public.data_pages__drafts where data_page_id = 'dd005002-0000-4000-8000-000000000002'$$,
  '42501', null, 'nobody deletes a draft without its page'
);
select throws_ok(
  $$update public.data_pages set config = '{"content": [1]}' where id = 'dd005002-0000-4000-8000-000000000002'$$,
  '23514', 'This page is in a newer format',
  'old content cannot be written over a page that has a draft'
);
select lives_ok(
  $$update public.data_pages set config = '{}' where id = 'dd005002-0000-4000-8000-000000000002'$$,
  'emptying the old content is allowed'
);

-- Visitors have no table privileges, even for a public page.
reset role;
select set_config('request.jwt.claims', '{}', true);
set local role anon;

select throws_ok(
  $$select * from public.data_pages__drafts$$,
  '42501', null, 'a visitor cannot read a draft'
);
select throws_ok(
  $$insert into public.data_pages__drafts (data_page_id, document, revision) values ('dd005005-0000-4000-8000-000000000005', '{"version": 1}', 1)$$,
  '42501', null, 'a visitor cannot add a draft'
);
select throws_ok(
  $$update public.data_pages__drafts set revision = revision + 1$$,
  '42501', null, 'a visitor cannot change a draft'
);

reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"dd000003-0000-4000-8000-000000000003"}', true);

select results_eq(
  $$select data_page_id from public.data_pages__drafts order by data_page_id$$,
  $$select null::uuid where false$$,
  'a viewer by share sees only editable drafts'
);

reset role;
delete from public.data_pages__drafts where data_page_id = 'dd005005-0000-4000-8000-000000000005';
set local role authenticated;

select throws_ok(
  $$insert into public.data_pages__drafts (data_page_id, document, revision) values ('dd005005-0000-4000-8000-000000000005', '{"version": 1}', 1)$$,
  '42501', null, 'a viewer by share cannot add the public page draft'
);
reset role;
insert into public.data_pages__drafts (data_page_id, document, revision)
select 'dd005005-0000-4000-8000-000000000005', '{"version": 1}', 1
where not exists (
  select 1 from public.data_pages__drafts where data_page_id = 'dd005005-0000-4000-8000-000000000005'
);
set local role authenticated;

select results_eq(
  $$with changed as (
    update public.data_pages__drafts set revision = revision + 1
    returning data_page_id
  ) select data_page_id from changed order by data_page_id$$,
  $$select null::uuid where false$$,
  'a viewer by share changes only editable drafts'
);


reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"dd000005-0000-4000-8000-000000000005"}', true);

select results_eq(
  $$select data_page_id from public.data_pages__drafts order by data_page_id$$,
  $$select null::uuid where false$$,
  'an app viewer sees only editable drafts'
);

reset role;
delete from public.data_pages__drafts where data_page_id = 'dd005005-0000-4000-8000-000000000005';
set local role authenticated;

select throws_ok(
  $$insert into public.data_pages__drafts (data_page_id, document, revision) values ('dd005005-0000-4000-8000-000000000005', '{"version": 1}', 1)$$,
  '42501', null, 'an app viewer cannot add the public page draft'
);
reset role;
insert into public.data_pages__drafts (data_page_id, document, revision)
select 'dd005005-0000-4000-8000-000000000005', '{"version": 1}', 1
where not exists (
  select 1 from public.data_pages__drafts where data_page_id = 'dd005005-0000-4000-8000-000000000005'
);
set local role authenticated;

select results_eq(
  $$with changed as (
    update public.data_pages__drafts set revision = revision + 1
    returning data_page_id
  ) select data_page_id from changed order by data_page_id$$,
  $$select null::uuid where false$$,
  'an app viewer changes only editable drafts'
);


reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"dd000009-0000-4000-8000-000000000009"}', true);

select results_eq(
  $$select data_page_id from public.data_pages__drafts order by data_page_id$$,
  $$select null::uuid where false$$,
  'a member of another workspace sees only editable drafts'
);

reset role;
delete from public.data_pages__drafts where data_page_id = 'dd005005-0000-4000-8000-000000000005';
set local role authenticated;

select throws_ok(
  $$insert into public.data_pages__drafts (data_page_id, document, revision) values ('dd005005-0000-4000-8000-000000000005', '{"version": 1}', 1)$$,
  '42501', null, 'a member of another workspace cannot add the public page draft'
);
reset role;
insert into public.data_pages__drafts (data_page_id, document, revision)
select 'dd005005-0000-4000-8000-000000000005', '{"version": 1}', 1
where not exists (
  select 1 from public.data_pages__drafts where data_page_id = 'dd005005-0000-4000-8000-000000000005'
);
set local role authenticated;

select results_eq(
  $$with changed as (
    update public.data_pages__drafts set revision = revision + 1
    returning data_page_id
  ) select data_page_id from changed order by data_page_id$$,
  $$select null::uuid where false$$,
  'a member of another workspace changes only editable drafts'
);


reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"dd000008-0000-4000-8000-000000000008"}', true);

select results_eq(
  $$select data_page_id from public.data_pages__drafts order by data_page_id$$,
  $$select null::uuid where false$$,
  'an unshared app editor sees only editable drafts'
);
select results_eq(
  $$select
    public.util__auth_user_can_access_resource(
      'data_page', 'dd005005-0000-4000-8000-000000000005', 'editor'
    ),
    public.util__auth_user_may_select_data_page('dd005005-0000-4000-8000-000000000005'),
    public.data_pages__auth_user_has_draft_grant('dd005005-0000-4000-8000-000000000005'),
    exists (
      select 1 from public.data_pages__drafts
      where data_page_id = 'dd005005-0000-4000-8000-000000000005'
    )$$,
  $$values (true, true, false, false)$$,
  'the permission RPCs distinguish editing a public page from reading its draft'
);
select throws_ok(
  $$update public.data_pages set config = '{"content": [1]}'
    where id = 'dd005005-0000-4000-8000-000000000005'$$,
  '23514', 'This page is in a newer format',
  'an unshared app editor cannot replace legacy content when a draft exists'
);

reset role;
update public.data_pages set config = '{}'
where id = 'dd005005-0000-4000-8000-000000000005';
delete from public.data_pages__drafts where data_page_id = 'dd005005-0000-4000-8000-000000000005';
set local role authenticated;

select throws_ok(
  $$insert into public.data_pages__drafts (data_page_id, document, revision) values ('dd005005-0000-4000-8000-000000000005', '{"version": 1}', 1)$$,
  '42501', null, 'an unshared app editor cannot add the public page draft'
);
reset role;
insert into public.data_pages__drafts (data_page_id, document, revision)
select 'dd005005-0000-4000-8000-000000000005', '{"version": 1}', 1
where not exists (
  select 1 from public.data_pages__drafts where data_page_id = 'dd005005-0000-4000-8000-000000000005'
);
set local role authenticated;

select results_eq(
  $$with changed as (
    update public.data_pages__drafts set revision = revision + 1
    returning data_page_id
  ) select data_page_id from changed order by data_page_id$$,
  $$select null::uuid where false$$,
  'an unshared app editor changes only editable drafts'
);


reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"dd000006-0000-4000-8000-000000000006"}', true);

select results_eq(
  $$select data_page_id from public.data_pages__drafts order by data_page_id$$,
  $$select null::uuid where false$$,
  'an unshared app admin sees only editable drafts'
);
select throws_ok(
  $$update public.data_pages set config = '{"content": [1]}'
    where id = 'dd005005-0000-4000-8000-000000000005'$$,
  '23514', 'This page is in a newer format',
  'an unshared app admin cannot replace legacy content when a draft exists'
);

reset role;
update public.data_pages set config = '{}'
where id = 'dd005005-0000-4000-8000-000000000005';
delete from public.data_pages__drafts where data_page_id = 'dd005005-0000-4000-8000-000000000005';
set local role authenticated;

select throws_ok(
  $$insert into public.data_pages__drafts (data_page_id, document, revision) values ('dd005005-0000-4000-8000-000000000005', '{"version": 1}', 1)$$,
  '42501', null, 'an unshared app admin cannot add the public page draft'
);
reset role;
insert into public.data_pages__drafts (data_page_id, document, revision)
select 'dd005005-0000-4000-8000-000000000005', '{"version": 1}', 1
where not exists (
  select 1 from public.data_pages__drafts where data_page_id = 'dd005005-0000-4000-8000-000000000005'
);
set local role authenticated;

select results_eq(
  $$with changed as (
    update public.data_pages__drafts set revision = revision + 1
    returning data_page_id
  ) select data_page_id from changed order by data_page_id$$,
  $$select null::uuid where false$$,
  'an unshared app admin changes only editable drafts'
);


reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"dd000001-0000-4000-8000-000000000001"}', true);

select results_eq(
  $$select data_page_id from public.data_pages__drafts order by data_page_id$$,
  $$values ('dd005001-0000-4000-8000-000000000001'::uuid), ('dd005002-0000-4000-8000-000000000002'::uuid), ('dd005005-0000-4000-8000-000000000005'::uuid)$$,
  'the workspace owner sees only editable drafts'
);

reset role;
delete from public.data_pages__drafts where data_page_id = 'dd005005-0000-4000-8000-000000000005';
set local role authenticated;

select lives_ok(
  $$insert into public.data_pages__drafts (data_page_id, document, revision) values ('dd005005-0000-4000-8000-000000000005', '{"version": 1}', 1)$$,
  'the workspace owner can add the public page draft'
);
reset role;
insert into public.data_pages__drafts (data_page_id, document, revision)
select 'dd005005-0000-4000-8000-000000000005', '{"version": 1}', 1
where not exists (
  select 1 from public.data_pages__drafts where data_page_id = 'dd005005-0000-4000-8000-000000000005'
);
set local role authenticated;

select results_eq(
  $$with changed as (
    update public.data_pages__drafts set revision = revision + 1
    returning data_page_id
  ) select data_page_id from changed order by data_page_id$$,
  $$values ('dd005001-0000-4000-8000-000000000001'::uuid), ('dd005002-0000-4000-8000-000000000002'::uuid), ('dd005005-0000-4000-8000-000000000005'::uuid)$$,
  'the workspace owner changes only editable drafts'
);


reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"dd000002-0000-4000-8000-000000000002"}', true);

select results_eq(
  $$select data_page_id from public.data_pages__drafts order by data_page_id$$,
  $$values ('dd005001-0000-4000-8000-000000000001'::uuid), ('dd005002-0000-4000-8000-000000000002'::uuid), ('dd005005-0000-4000-8000-000000000005'::uuid)$$,
  'a settings admin sees only editable drafts'
);

reset role;
delete from public.data_pages__drafts where data_page_id = 'dd005005-0000-4000-8000-000000000005';
set local role authenticated;

select lives_ok(
  $$insert into public.data_pages__drafts (data_page_id, document, revision) values ('dd005005-0000-4000-8000-000000000005', '{"version": 1}', 1)$$,
  'a settings admin can add the public page draft'
);
reset role;
insert into public.data_pages__drafts (data_page_id, document, revision)
select 'dd005005-0000-4000-8000-000000000005', '{"version": 1}', 1
where not exists (
  select 1 from public.data_pages__drafts where data_page_id = 'dd005005-0000-4000-8000-000000000005'
);
set local role authenticated;

select results_eq(
  $$with changed as (
    update public.data_pages__drafts set revision = revision + 1
    returning data_page_id
  ) select data_page_id from changed order by data_page_id$$,
  $$values ('dd005001-0000-4000-8000-000000000001'::uuid), ('dd005002-0000-4000-8000-000000000002'::uuid), ('dd005005-0000-4000-8000-000000000005'::uuid)$$,
  'a settings admin changes only editable drafts'
);


reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"dd000004-0000-4000-8000-000000000004"}', true);

select results_eq(
  $$select data_page_id from public.data_pages__drafts order by data_page_id$$,
  $$values ('dd005002-0000-4000-8000-000000000002'::uuid)$$,
  'an editor by share sees only editable drafts'
);

reset role;
delete from public.data_pages__drafts where data_page_id = 'dd005005-0000-4000-8000-000000000005';
set local role authenticated;

select throws_ok(
  $$insert into public.data_pages__drafts (data_page_id, document, revision) values ('dd005005-0000-4000-8000-000000000005', '{"version": 1}', 1)$$,
  '42501', null, 'an editor by share cannot add the public page draft'
);
reset role;
insert into public.data_pages__drafts (data_page_id, document, revision)
select 'dd005005-0000-4000-8000-000000000005', '{"version": 1}', 1
where not exists (
  select 1 from public.data_pages__drafts where data_page_id = 'dd005005-0000-4000-8000-000000000005'
);
set local role authenticated;

select results_eq(
  $$with changed as (
    update public.data_pages__drafts set revision = revision + 1
    returning data_page_id
  ) select data_page_id from changed order by data_page_id$$,
  $$values ('dd005002-0000-4000-8000-000000000002'::uuid)$$,
  'an editor by share changes only editable drafts'
);


-- A first save starts at revision 1 and records its own metadata.
reset role;
delete from public.data_pages__drafts where data_page_id = 'dd005002-0000-4000-8000-000000000002';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"dd000004-0000-4000-8000-000000000004"}', true);

select throws_ok(
  $$insert into public.data_pages__drafts (data_page_id, document, revision)
    values ('dd005002-0000-4000-8000-000000000002', '{"version": 1}', 2)$$,
  '23514', 'This page was changed by someone else',
  'a first draft cannot begin above revision 1'
);
select throws_ok(
  $$insert into public.data_pages__drafts (data_page_id, document, revision)
    values ('dd005002-0000-4000-8000-000000000002', '[]', 1)$$,
  '22023', 'A page draft must be a JSON object',
  'a first draft must be an object'
);

select lives_ok(
  $$insert into public.data_pages__drafts (data_page_id, document, revision)
    values ('dd005002-0000-4000-8000-000000000002', '{"version": 1}', 1)$$,
  'an editor by share can add the shared page draft'
);

-- During deletion only someone who can delete the page may lock it.
reset role;
delete from public.data_pages__drafts where data_page_id = 'dd005002-0000-4000-8000-000000000002';
update public.data_pages
set config = '{"content": [], "root": {}}',
    snapshot_transition_kind = 'delete',
    snapshot_transition_revision = gen_random_uuid(),
    snapshot_transition_prior_visibility = visibility
where id = 'dd005002-0000-4000-8000-000000000002';
set local role authenticated;
select throws_ok(
  $$insert into public.data_pages__drafts (data_page_id, document, revision)
    values ('dd005002-0000-4000-8000-000000000002', '{"version": 1}', 1)$$,
  '42501', null,
  'a shared editor cannot create a draft without access to the config being deleted'
);

reset role;
delete from public.data_pages__drafts where data_page_id = 'dd005002-0000-4000-8000-000000000002';
update public.data_pages
set snapshot_transition_kind = null,
    snapshot_transition_revision = null,
    snapshot_transition_prior_visibility = null
where id = 'dd005002-0000-4000-8000-000000000002';
update public.data_pages
set snapshot_transition_kind = 'publish',
    snapshot_transition_revision = gen_random_uuid(),
    snapshot_transition_prior_visibility = visibility,
    snapshot_transition_target_visibility = 'workspace'
where id = 'dd005002-0000-4000-8000-000000000002';
set local role authenticated;
select lives_ok(
  $$insert into public.data_pages__drafts (data_page_id, document, revision)
    values ('dd005002-0000-4000-8000-000000000002', '{"version": 1}', 1)$$,
  'an editor by share can add the shared page draft during publication'
);
select is(
  (select original_config from public.data_pages__drafts where data_page_id = 'dd005002-0000-4000-8000-000000000002'),
  '{"content": [], "root": {}}'::jsonb,
  'the first save during publication keeps the original content'
);
select throws_ok(
  $$update public.data_pages__drafts set
    data_page_id = 'dd005005-0000-4000-8000-000000000005', revision = revision + 1
    where data_page_id = 'dd005002-0000-4000-8000-000000000002'$$,
  '23514', 'This page was changed by someone else',
  'a saved draft cannot move to another page'
);

select throws_ok(
  $$update public.data_pages__drafts set updated_by = null
    where data_page_id = 'dd005002-0000-4000-8000-000000000002'$$,
  '23514', 'This page was changed by someone else',
  'clearing who saved directly still requires the next revision'
);

reset role;
select lives_ok(
  $$delete from auth.users where id = 'dd000004-0000-4000-8000-000000000004'$$,
  'deleting the last editor keeps the saved draft'
);
select results_eq(
  $$select revision, updated_by from public.data_pages__drafts
    where data_page_id = 'dd005002-0000-4000-8000-000000000002'$$,
  $$values (1::bigint, null::uuid)$$,
  'deleting the last editor clears the name without changing revision'
);

delete from public.data_pages where id = 'dd005002-0000-4000-8000-000000000002';
select is_empty(
  $$select 1 from public.data_pages__drafts where data_page_id = 'dd005002-0000-4000-8000-000000000002'$$,
  'deleting a page removes its draft'
);

select * from finish();

rollback;
