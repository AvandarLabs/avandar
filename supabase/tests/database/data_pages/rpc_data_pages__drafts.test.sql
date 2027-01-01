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


insert into public.data_pages (id, workspace_id, owner_id, owner_profile_id, name, description, config)
values (
  'dd005003-0000-4000-8000-000000000003', 'dd001001-0000-4000-8000-000000000001',
  'dd000001-0000-4000-8000-000000000001', 'dd003001-0000-4000-8000-000000000001',
  'Old page', 'Old description', '{"content":["old"],"root":{}}'
);
insert into public.resource_shares (workspace_id, resource_type, resource_id, principal_type, principal_id, role)
values (
  'dd001001-0000-4000-8000-000000000001', 'data_page',
  'dd005003-0000-4000-8000-000000000003', 'user',
  'dd000004-0000-4000-8000-000000000004', 'editor'
);
insert into public.data_pages__drafts (data_page_id, document, revision)
values ('dd005005-0000-4000-8000-000000000005', '{"version":1}', 1);

create temporary table saved_results (label text primary key, id uuid, value jsonb);
grant all on saved_results to authenticated;

/** Captures the database code, hint, and message returned to the client. */
create function pg_temp.util__call_error (p_sql text) returns text language plpgsql as $$
declare
  v_hint text;
begin
  execute p_sql;
  return null;
exception when others then
  get stacked diagnostics v_hint = pg_exception_hint;
  return sqlstate || ':' || coalesce(v_hint, '') || ':' || sqlerrm;
end;
$$;

select plan(56);

select is_empty(
  $$select id from public.data_pages
    where 'dashboard'::public.data_page_type is distinct from page_type
      and workspace_id = 'dd001001-0000-4000-8000-000000000001'$$,
  'all existing page fixtures have the dashboard type'
);
select is(
  (select count(*) from pg_proc where pronamespace = 'public'::regnamespace and proname = 'rpc_data_pages__create'),
  1::bigint, 'page creation has exactly one function signature'
);
select is(
  (select count(*) from pg_proc where pronamespace = 'public'::regnamespace and proname = 'rpc_data_pages__save_draft'),
  1::bigint, 'draft saving has exactly one function signature'
);
select is(
  (select count(*) from pg_proc where pronamespace = 'public'::regnamespace and proname = 'rpc_data_pages__create_copy'),
  1::bigint, 'page copying has exactly one function signature'
);

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"dd000001-0000-4000-8000-000000000001"}', true);
insert into saved_results (label, id)
values ('created', public.rpc_data_pages__create('dd001001-0000-4000-8000-000000000001', '  Meals  ', '{"version":1}'));
select results_eq(
  $$select p.name, p.config, p.visibility::text, p.owner_id, p.owner_profile_id,
      d.document, d.revision, d.original_config
    from public.data_pages p join public.data_pages__drafts d on d.data_page_id = p.id
    where p.id = (select id from saved_results where label = 'created')$$,
  $$values ('Meals'::text, '{}'::jsonb, 'draft'::text,
    'dd000001-0000-4000-8000-000000000001'::uuid, 'dd003001-0000-4000-8000-000000000001'::uuid,
    '{"version":1}'::jsonb, 1::bigint, null::jsonb)$$,
  'creating a page trims its name and stores an owned private first draft'
);
select is(
  (select page_type::text from public.data_pages where id = (select id from saved_results where label = 'created')),
  'blank', 'creating a page without a type makes it blank'
);
insert into public.data_pages (id, workspace_id, owner_profile_id, name, config)
values (
  'dd005006-0000-4000-8000-000000000006', 'dd001001-0000-4000-8000-000000000001',
  'dd003001-0000-4000-8000-000000000001', 'Old-style creation', '{}'
);
select is(
  (select page_type::text from public.data_pages where id = 'dd005006-0000-4000-8000-000000000006'),
  'dashboard', 'a direct insert without a type defaults to dashboard'
);
select throws_ok(
  $$select public.rpc_data_pages__create('dd001001-0000-4000-8000-000000000001', 'Invalid document', '[]')$$,
  '22023', 'A page draft must be a JSON object', 'invalid content refuses the whole creation'
);
select is((select count(*) from public.data_pages where name = 'Invalid document'), 0::bigint,
  'a failed first draft leaves no page');

select set_config('request.jwt.claims', '{"sub":"dd000008-0000-4000-8000-000000000008"}', true);
insert into saved_results (label, id)
values ('donor_report', public.rpc_data_pages__create(
  'dd001001-0000-4000-8000-000000000001', 'Donor report', '{"version":1}', 'donor_report'::public.data_page_type
));
select is(
  (select page_type::text from public.data_pages where id = (select id from saved_results where label = 'donor_report')),
  'donor_report', 'creating a page with a type stores that type'
);

select set_config('request.jwt.claims', '{"sub":"dd000005-0000-4000-8000-000000000005"}', true);
select throws_ok(
  $$select public.rpc_data_pages__create('dd001001-0000-4000-8000-000000000001', 'Viewer creation', '{"version":1}')$$,
  '42501', null, 'an app viewer cannot create a page'
);
select set_config('request.jwt.claims', '{"sub":"dd000009-0000-4000-8000-000000000009"}', true);
select is(
  pg_temp.util__call_error($$select public.rpc_data_pages__create('dd001001-0000-4000-8000-000000000001', 'Other workspace creation', '{"version":1}')$$),
  '42501:data_page_not_editable:You cannot create pages in this workspace',
  'creation in another workspace reports the edit permission hint'
);
reset role;
select is((select count(*) from public.data_pages where name in ('Viewer creation', 'Other workspace creation')), 0::bigint,
  'unauthorized creation leaves no page');
update public.data_pages set page_type = 'donor_report'
where id = 'dd005002-0000-4000-8000-000000000002';

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"dd000004-0000-4000-8000-000000000004"}', true);
select is(
  public.rpc_data_pages__save_draft('dd005002-0000-4000-8000-000000000002', 0, '{"version":1,"snake_key":{"KeepCase":true}}'),
  1::bigint, 'an editor by share can save the first draft'
);
select results_eq(
  $$select p.config, d.original_config, d.document from public.data_pages p
    join public.data_pages__drafts d on d.data_page_id = p.id
    where p.id = 'dd005002-0000-4000-8000-000000000002'$$,
  $$values ('{"content":[],"root":{}}'::jsonb, '{"content":[],"root":{}}'::jsonb,
    '{"version":1,"snake_key":{"KeepCase":true}}'::jsonb)$$,
  'a first save preserves legacy content and exact document keys'
);
select is(
  pg_temp.util__call_error($$select public.rpc_data_pages__save_draft('dd005002-0000-4000-8000-000000000002', 0, '{"version":1,"lost":true}')$$),
  '23514:stale_draft:This page was changed by someone else', 'a duplicate first save reports stale_draft'
);
select is(public.rpc_data_pages__save_draft('dd005002-0000-4000-8000-000000000002', 1, '{"version":1,"header":{"title":" New title "}}'),
  2::bigint, 'a save from the current revision advances exactly once');
select is((select page_type::text from public.data_pages where id = 'dd005002-0000-4000-8000-000000000002'),
  'donor_report', 'a draft save without a type leaves the current type alone');
select is((select name from public.data_pages where id = 'dd005002-0000-4000-8000-000000000002'),
  'New title', 'an unpublished page follows its trimmed draft title');
select is(
  pg_temp.util__call_error($$select public.rpc_data_pages__save_draft('dd005002-0000-4000-8000-000000000002', 1, '{"version":1,"header":{"title":"Lost title"}}')$$),
  '23514:stale_draft:This page was changed by someone else', 'an outdated save reports stale_draft'
);
select results_eq(
  $$select p.name, d.document, d.revision from public.data_pages p
    join public.data_pages__drafts d on d.data_page_id = p.id
    where p.id = 'dd005002-0000-4000-8000-000000000002'$$,
  $$values ('New title'::text, '{"version":1,"header":{"title":" New title "}}'::jsonb, 2::bigint)$$,
  'a stale save leaves the accepted name and document intact'
);
select is(public.rpc_data_pages__save_draft(
    'dd005002-0000-4000-8000-000000000002', 2, '{"version":1,"header":{"title":"   "}}', 'article'::public.data_page_type
  ),
  3::bigint, 'a blank title still saves the next draft revision');
select is((select name from public.data_pages where id = 'dd005002-0000-4000-8000-000000000002'),
  'New title', 'a blank draft title does not empty the page name');
select is((select page_type::text from public.data_pages where id = 'dd005002-0000-4000-8000-000000000002'),
  'article', 'an editor by share can change the type while saving');
select is(
  pg_temp.util__call_error($$select public.rpc_data_pages__save_draft(
    'dd005002-0000-4000-8000-000000000002', 1, '{"version":1}', 'dashboard'::public.data_page_type
  )$$),
  '23514:stale_draft:This page was changed by someone else', 'a stale save with a different type reports stale_draft'
);
select is((select page_type::text from public.data_pages where id = 'dd005002-0000-4000-8000-000000000002'),
  'article', 'a stale save cannot overwrite the type');

-- Whole-row snapshots catch writes even when now() is constant in this test.
reset role;
update public.data_pages set snapshot_transition_kind = 'publish',
  snapshot_transition_revision = gen_random_uuid(),
  snapshot_transition_prior_revision = snapshot_revision,
  snapshot_transition_prior_visibility = visibility, snapshot_transition_target_visibility = 'public'
where id = 'dd005002-0000-4000-8000-000000000002';
update public.data_pages set visibility = 'public', snapshot_revision = snapshot_transition_revision,
  snapshot_transition_kind = null, snapshot_transition_revision = null,
  snapshot_transition_prior_revision = null, snapshot_transition_prior_visibility = null,
  snapshot_transition_target_visibility = null
where id = 'dd005002-0000-4000-8000-000000000002';
insert into saved_results (label, value)
select 'published', to_jsonb(p) || jsonb_build_object('row_version', p.ctid::text)
from public.data_pages p where id = 'dd005002-0000-4000-8000-000000000002';
set local role authenticated;
select is(public.rpc_data_pages__save_draft(
    'dd005002-0000-4000-8000-000000000002', 3, '{"version":1,"header":{"title":"Other"}}', 'article'::public.data_page_type
  ),
  4::bigint, 'a published page accepts a new private draft revision');
select is(
  (select to_jsonb(p) || jsonb_build_object('row_version', p.ctid::text) from public.data_pages p
    where id = 'dd005002-0000-4000-8000-000000000002'),
  (select value from saved_results where label = 'published'), 'saving a public draft does not write its published row'
);
reset role;
update public.data_pages set visibility = 'draft', snapshot_transition_kind = 'unpublish',
  snapshot_transition_revision = gen_random_uuid(),
  snapshot_transition_prior_revision = snapshot_revision, snapshot_transition_prior_visibility = visibility
where id = 'dd005002-0000-4000-8000-000000000002';
update public.data_pages set snapshot_revision = null, snapshot_transition_kind = null,
  snapshot_transition_revision = null, snapshot_transition_prior_revision = null,
  snapshot_transition_prior_visibility = null
where id = 'dd005002-0000-4000-8000-000000000002';
update public.data_pages set snapshot_transition_kind = 'publish', snapshot_transition_revision = gen_random_uuid(),
  snapshot_transition_prior_visibility = 'draft', snapshot_transition_target_visibility = 'workspace'
where id = 'dd005002-0000-4000-8000-000000000002';
insert into saved_results (label, value)
select 'claimed', to_jsonb(p) || jsonb_build_object('row_version', p.ctid::text)
from public.data_pages p where id = 'dd005002-0000-4000-8000-000000000002';
set local role authenticated;
select is(public.rpc_data_pages__save_draft(
    'dd005002-0000-4000-8000-000000000002', 4, '{"version":1,"header":{"title":"During publication"}}', 'wrapup'::public.data_page_type
  ),
  5::bigint, 'a shared editor can save while publication is claimed');
select is((select document from public.data_pages__drafts where data_page_id = 'dd005002-0000-4000-8000-000000000002'),
  '{"version":1,"header":{"title":"During publication"}}'::jsonb, 'the new draft is stored during a publish claim');
select is(
  (select to_jsonb(p) || jsonb_build_object('row_version', p.ctid::text) from public.data_pages p
    where id = 'dd005002-0000-4000-8000-000000000002'),
  (select value from saved_results where label = 'claimed'), 'saving during publication leaves the claim and page row untouched'
);
reset role;
update public.data_pages set snapshot_transition_kind = 'abort_publish'
where id = 'dd005002-0000-4000-8000-000000000002';
update public.data_pages set snapshot_transition_kind = null, snapshot_transition_revision = null,
  snapshot_transition_prior_visibility = null, snapshot_transition_target_visibility = null
where id = 'dd005002-0000-4000-8000-000000000002';
set local role authenticated;

select set_config('request.jwt.claims', '{"sub":"dd000005-0000-4000-8000-000000000005"}', true);
select is(pg_temp.util__call_error($$select public.rpc_data_pages__save_draft('dd005005-0000-4000-8000-000000000005', 1, '{"version":1}')$$),
  '42501:data_page_not_editable:You cannot edit this page', 'an app viewer cannot save a public page draft');
select set_config('request.jwt.claims', '{"sub":"dd000008-0000-4000-8000-000000000008"}', true);
select is(pg_temp.util__call_error($$select public.rpc_data_pages__save_draft('dd005002-0000-4000-8000-000000000002', 1, '{"version":1}')$$),
  '42501:data_page_not_editable:You cannot edit this page', 'an unshared app editor cannot save a private page draft');
reset role;
update public.data_pages set snapshot_transition_kind = 'publish',
  snapshot_transition_revision = gen_random_uuid(),
  snapshot_transition_prior_revision = snapshot_revision,
  snapshot_transition_prior_visibility = visibility, snapshot_transition_target_visibility = 'public'
where id = 'dd005002-0000-4000-8000-000000000002';
update public.data_pages set visibility = 'public', snapshot_revision = snapshot_transition_revision,
  snapshot_transition_kind = null, snapshot_transition_revision = null,
  snapshot_transition_prior_revision = null, snapshot_transition_prior_visibility = null,
  snapshot_transition_target_visibility = null
where id = 'dd005002-0000-4000-8000-000000000002';
set local role authenticated;
select is(pg_temp.util__call_error($$select public.rpc_data_pages__save_draft('dd005002-0000-4000-8000-000000000002', 5, '{"version":1}')$$),
  '42501:data_page_not_editable:You cannot edit this page', 'public visibility does not let an unshared app editor save the draft');
select is(pg_temp.util__call_error($$select public.rpc_data_pages__create_copy('dd005002-0000-4000-8000-000000000002', 'Unauthorized copy', '{"version":1}')$$),
  '42501:data_page_not_editable:You cannot copy this page', 'public visibility does not let an unshared app editor copy the draft');
select set_config('request.jwt.claims', '{"sub":"dd000003-0000-4000-8000-000000000003"}', true);
select is(pg_temp.util__call_error($$select public.rpc_data_pages__create_copy('dd005001-0000-4000-8000-000000000001', 'Unauthorized copy', '{"version":1}')$$),
  '42501:data_page_not_editable:You cannot copy this page', 'a viewer by share cannot copy the page');
select set_config('request.jwt.claims', '{"sub":"dd000009-0000-4000-8000-000000000009"}', true);
select is(pg_temp.util__call_error($$select public.rpc_data_pages__create_copy('dd005002-0000-4000-8000-000000000002', 'Unauthorized copy', '{"version":1}')$$),
  '42501:data_page_not_editable:You cannot copy this page', 'another workspace cannot copy the page');
reset role;
select is((select count(*) from public.data_pages where name = 'Unauthorized copy'), 0::bigint,
  'unauthorized copies leave no pages');

select set_config('request.jwt.claims', '{}', true);
set local role anon;
select throws_ok($$select public.rpc_data_pages__create(
    'dd001001-0000-4000-8000-000000000001', 'Visitor', '{"version":1}', 'article'::public.data_page_type
  )$$,
  '42501', 'permission denied for function rpc_data_pages__create', 'visitors cannot call page creation');
select throws_ok($$select public.rpc_data_pages__save_draft(
    'dd005005-0000-4000-8000-000000000005', 1, '{"version":1}', 'article'::public.data_page_type
  )$$,
  '42501', 'permission denied for function rpc_data_pages__save_draft', 'visitors cannot call draft saving');
select throws_ok($$select public.rpc_data_pages__create_copy(
    'dd005005-0000-4000-8000-000000000005', 'Visitor', '{"version":1}', 'article'::public.data_page_type
  )$$,
  '42501', 'permission denied for function rpc_data_pages__create_copy', 'visitors cannot call page copying');

reset role;
insert into public.data_pages__publish_settings (data_page_id, settings)
values ('dd005002-0000-4000-8000-000000000002',
  '{"version":1,"slices":{"dd00d001-0000-4000-8000-000000000001":{"mode":"all_columns"}},"later":true}');
update public.data_pages set description = 'Shared description'
where id = 'dd005002-0000-4000-8000-000000000002';
insert into saved_results (label, value)
select 'original', jsonb_build_object('page', to_jsonb(p), 'draft', to_jsonb(d))
from public.data_pages p join public.data_pages__drafts d on d.data_page_id = p.id
where p.id = 'dd005002-0000-4000-8000-000000000002';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"dd000004-0000-4000-8000-000000000004"}', true);
select throws_ok($$select public.rpc_data_pages__create_copy('dd005002-0000-4000-8000-000000000002', 'No creation rights', '{"version":1}')$$,
  '42501', null, 'a shared editor still needs permission to create new pages');
reset role;
select is((select count(*) from public.data_pages where name = 'No creation rights'), 0::bigint,
  'a copy denied by create permission leaves no page');
-- Source access comes from the share; creating a new row also needs an app role.
update public.workspace_memberships set role_group_id = 'dd00cf08-0000-4000-8000-000000000008'
where id = 'dd002004-0000-4000-8000-000000000004';
set local role authenticated;
insert into saved_results (label, id)
values ('copy', public.rpc_data_pages__create_copy('dd005002-0000-4000-8000-000000000002', '  Meals (copy)  ', '{"version":1,"header":{"title":"Meals (copy)"}}'));
select results_eq(
  $$select p.name, p.description, p.owner_id, p.owner_profile_id, p.visibility::text, p.config,
      d.document, d.revision, d.original_config
    from public.data_pages p join public.data_pages__drafts d on d.data_page_id = p.id
    where p.id = (select id from saved_results where label = 'copy')$$,
  $$values ('Meals (copy)'::text, 'Shared description'::text,
    'dd000004-0000-4000-8000-000000000004'::uuid, 'dd003004-0000-4000-8000-000000000004'::uuid,
    'draft'::text, '{}'::jsonb, '{"version":1,"header":{"title":"Meals (copy)"}}'::jsonb, 1::bigint, null::jsonb)$$,
  'a copy belongs to the caller with its supplied document and a private first draft'
);
select is(
  (select page_type::text from public.data_pages where id = (select id from saved_results where label = 'copy')),
  'article', 'a copy without a type keeps the source type'
);
insert into saved_results (label, id)
values ('blank_copy', public.rpc_data_pages__create_copy(
  'dd005002-0000-4000-8000-000000000002', 'Blank copy', '{"version":1}', 'blank'::public.data_page_type
));
select is(
  (select page_type::text from public.data_pages where id = (select id from saved_results where label = 'blank_copy')),
  'blank', 'a copy with an explicit type uses that type'
);
select is(
  (select settings from public.data_pages__publish_settings where data_page_id = (select id from saved_results where label = 'copy')),
  '{"version":1,"slices":{"dd00d001-0000-4000-8000-000000000001":{"mode":"all_columns"}},"later":true}'::jsonb,
  'copying retains all publish settings including unknown keys'
);
select is(
  (select jsonb_build_object('page', to_jsonb(p), 'draft', to_jsonb(d)) from public.data_pages p
    join public.data_pages__drafts d on d.data_page_id = p.id where p.id = 'dd005002-0000-4000-8000-000000000002'),
  (select value from saved_results where label = 'original'), 'copying leaves the source page and draft unchanged'
);
reset role;
update public.data_pages set is_restricted = true where id = 'dd005002-0000-4000-8000-000000000002';
set local role authenticated;
insert into saved_results (label, id)
values ('restricted', public.rpc_data_pages__create_copy('dd005002-0000-4000-8000-000000000002', 'Restricted copy', '{"version":1}'));
select is((select is_restricted from public.data_pages where id = (select id from saved_results where label = 'restricted')),
  true, 'a copy retains the source restriction');
insert into saved_results (label, id)
values ('legacy', public.rpc_data_pages__create_copy('dd005003-0000-4000-8000-000000000003', 'Legacy copy', null));
select is((select config from public.data_pages where id = (select id from saved_results where label = 'legacy')),
  '{"content":["old"],"root":{}}'::jsonb, 'a null-document copy retains old-format content');
select is((select count(*) from public.data_pages__drafts where data_page_id = (select id from saved_results where label = 'legacy')),
  0::bigint, 'an old-format copy has no draft');
select is(pg_temp.util__call_error($$select public.rpc_data_pages__create_copy('dd005002-0000-4000-8000-000000000002', 'Invalid legacy copy', null)$$),
  '23514:data_page_has_draft:This page is in a newer format', 'a page with a draft cannot be copied as old-format content');

reset role;
/** Refuses publish-settings insertion to exercise the copy transaction. */
create function pg_temp.data_pages__publish_settings__refuse_copy () returns trigger language plpgsql as $$
begin
  raise exception 'Publish settings unavailable';
end;
$$;
create trigger tr__data_pages__publish_settings__refuse_copy before insert on public.data_pages__publish_settings
for each row execute function pg_temp.data_pages__publish_settings__refuse_copy();
insert into saved_results (label, value)
select 'before_failure', jsonb_build_object('pages', (select count(*) from public.data_pages),
  'drafts', (select count(*) from public.data_pages__drafts));
set local role authenticated;
select throws_ok($$select public.rpc_data_pages__create_copy('dd005002-0000-4000-8000-000000000002', 'Failed copy', '{"version":1}')$$,
  'P0001', 'Publish settings unavailable', 'a publish-settings failure rejects the copy');
reset role;
select is(
  jsonb_build_object('pages', (select count(*) from public.data_pages), 'drafts', (select count(*) from public.data_pages__drafts)),
  (select value from saved_results where label = 'before_failure'), 'a failed copy leaves no new page or draft'
);
drop trigger tr__data_pages__publish_settings__refuse_copy on public.data_pages__publish_settings;
delete from public.data_pages where id = 'dd005002-0000-4000-8000-000000000002';
set local role authenticated;
select is((select name from public.data_pages where id = (select id from saved_results where label = 'copy')),
  'Meals (copy)', 'a copy survives deletion of its source');
select is(
  (select settings from public.data_pages__publish_settings where data_page_id = (select id from saved_results where label = 'copy')),
  '{"version":1,"slices":{"dd00d001-0000-4000-8000-000000000001":{"mode":"all_columns"}},"later":true}'::jsonb,
  'a copy keeps its publish settings after source deletion'
);
select * from finish();
rollback;
