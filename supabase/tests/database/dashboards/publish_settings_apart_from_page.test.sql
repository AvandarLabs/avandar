\set ON_ERROR_STOP on

begin;

set search_path to extensions, public;

insert into auth.users (id, email, aud, role)
values
  ('d2400001-0000-4000-8000-000000000001', 'd240_person1@test.dev', 'authenticated', 'authenticated');

insert into public.workspaces (id, owner_id, name, slug)
values
  ('d2401001-0000-4000-8000-000000000001', 'd2400001-0000-4000-8000-000000000001', 'Publish settings workspace', 'd240-publish-settings');

insert into public.workspace_memberships (id, workspace_id, user_id)
values
  ('d2402001-0000-4000-8000-000000000001', 'd2401001-0000-4000-8000-000000000001', 'd2400001-0000-4000-8000-000000000001');

insert into public.user_profiles (id, user_id, workspace_id, membership_id, full_name, display_name)
values
  ('d2403001-0000-4000-8000-000000000001', 'd2400001-0000-4000-8000-000000000001', 'd2401001-0000-4000-8000-000000000001', 'd2402001-0000-4000-8000-000000000001', 'Person 1', 'Person 1');

insert into public.dashboards (id, workspace_id, owner_id, owner_profile_id, name, config)
values
  ('d2404001-0000-4000-8000-000000000001', 'd2401001-0000-4000-8000-000000000001', 'd2400001-0000-4000-8000-000000000001', 'd2403001-0000-4000-8000-000000000001', 'Publish settings page', '{}');

select plan(4);

update public.dashboards
set snapshot_transition_kind = 'publish',
    snapshot_transition_revision = 'd2405001-0000-4000-8000-000000000001',
    snapshot_transition_prior_revision = snapshot_revision,
    snapshot_transition_prior_visibility = visibility,
    snapshot_transition_target_visibility = 'workspace'
where id = 'd2404001-0000-4000-8000-000000000001';

update public.dashboards
set config = '{"content": [1], "publish_config": {"slices": {}}}'::jsonb
where id = 'd2404001-0000-4000-8000-000000000001';
select is(
  (select config from public.dashboards where id = 'd2404001-0000-4000-8000-000000000001'),
  '{"content": [1]}'::jsonb,
  'saving a page stores the page without publish settings'
);

select throws_ok(
  $$update public.dashboards
    set visibility = 'workspace',
        snapshot_revision = 'd2405001-0000-4000-8000-000000000001',
        snapshot_transition_kind = null, snapshot_transition_revision = null,
        snapshot_transition_prior_revision = null,
        snapshot_transition_prior_visibility = null,
        snapshot_transition_target_visibility = null,
        config = '{"content": [1], "publish_config": {"slices": {}}}'::jsonb
    where id = 'd2404001-0000-4000-8000-000000000001'$$,
  '23514',
  'Publish settings are stored in data_pages__publish_settings',
  'a publish that carries its settings inside the page is refused'
);
select lives_ok(
  $$update public.dashboards
    set visibility = 'workspace',
        snapshot_revision = 'd2405001-0000-4000-8000-000000000001',
        snapshot_transition_kind = null, snapshot_transition_revision = null,
        snapshot_transition_prior_revision = null,
        snapshot_transition_prior_visibility = null,
        snapshot_transition_target_visibility = null
    where id = 'd2404001-0000-4000-8000-000000000001'$$,
  'a publish that leaves the page content alone is accepted'
);

-- Unpublishing does not depend on settings.
select lives_ok(
  $$update public.dashboards
    set visibility = 'draft',
        snapshot_transition_kind = 'unpublish',
        snapshot_transition_revision = 'd2405002-0000-4000-8000-000000000002',
        snapshot_transition_prior_revision = snapshot_revision,
        snapshot_transition_prior_visibility = visibility
    where id = 'd2404001-0000-4000-8000-000000000001';
    update public.dashboards
    set snapshot_revision = null,
        snapshot_transition_kind = null, snapshot_transition_revision = null,
        snapshot_transition_prior_revision = null,
        snapshot_transition_prior_visibility = null,
        snapshot_transition_target_visibility = null
    where id = 'd2404001-0000-4000-8000-000000000001'$$,
  'unpublishing does not need the settings'
);
select * from finish();
rollback;
