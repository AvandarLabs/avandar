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

insert into public.data_pages__publish_settings (data_page_id, settings)
values (
  'd2404001-0000-4000-8000-000000000001',
  '{"version": 1, "slices": {"d2406001-0000-4000-8000-000000000001": {"mode": "queried"}}}'
);

select plan(18);

insert into public.dashboards (
  id, workspace_id, owner_id, owner_profile_id, name, config
)
values (
  'd2404002-0000-4000-8000-000000000002',
  'd2401001-0000-4000-8000-000000000001',
  'd2400001-0000-4000-8000-000000000001',
  'd2403001-0000-4000-8000-000000000001',
  'Draft settings page',
  '{"content": [2], "publish_config": {"slices": {}}}'
);

select is(
  (
    select config from public.dashboards
    where id = 'd2404002-0000-4000-8000-000000000002'
  ),
  '{"content": [2]}'::jsonb,
  'creating a draft stores page content without publish settings'
);

update public.dashboards
set config = '{"content": [3], "publish_config": {"slices": {}}}'
where id = 'd2404002-0000-4000-8000-000000000002';

select is(
  (
    select config from public.dashboards
    where id = 'd2404002-0000-4000-8000-000000000002'
  ),
  '{"content": [3]}'::jsonb,
  'saving a settled draft stores page content without publish settings'
);

select throws_ok(
  $$insert into public.dashboards (
      id, workspace_id, owner_id, owner_profile_id, name, config,
      visibility, snapshot_revision
    ) values (
      'd2404003-0000-4000-8000-000000000003',
      'd2401001-0000-4000-8000-000000000001',
      'd2400001-0000-4000-8000-000000000001',
      'd2403001-0000-4000-8000-000000000001',
      'Published settings page',
      '{"content": [4], "publish_config": {"slices": {}}}',
      'workspace',
      'd2405004-0000-4000-8000-000000000004'
    )$$,
  '23514',
  'Publish settings are stored in data_pages__publish_settings',
  'creating a published page with embedded settings is refused'
);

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

select lives_ok(
  $$update public.dashboards
    set snapshot_revision = snapshot_revision
    where id = 'd2404001-0000-4000-8000-000000000001'$$,
  'an unchanged snapshot without embedded settings is accepted'
);

select is(
  (
    select config from public.dashboards
    where id = 'd2404001-0000-4000-8000-000000000001'
  ),
  '{"content": [1]}'::jsonb,
  'an update without config preserves page content'
);

update public.dashboards
set snapshot_transition_kind = 'publish',
    snapshot_transition_revision = 'd2405002-0000-4000-8000-000000000002',
    snapshot_transition_prior_revision = snapshot_revision,
    snapshot_transition_prior_visibility = visibility,
    snapshot_transition_target_visibility = 'workspace'
where id = 'd2404001-0000-4000-8000-000000000001';

-- A stored row with embedded settings exercises the snapshot-only boundary.
alter table public.dashboards
  disable trigger tr__dashboards__keep_publish_settings_apart;
update public.dashboards
set config = '{"content": [1], "publish_config": {"slices": {}}}'
where id = 'd2404001-0000-4000-8000-000000000001';
alter table public.dashboards
  enable trigger tr__dashboards__keep_publish_settings_apart;

select throws_ok(
  $$update public.dashboards
    set snapshot_revision = 'd2405002-0000-4000-8000-000000000002',
        snapshot_transition_kind = null, snapshot_transition_revision = null,
        snapshot_transition_prior_revision = null,
        snapshot_transition_prior_visibility = null,
        snapshot_transition_target_visibility = null
    where id = 'd2404001-0000-4000-8000-000000000001'$$,
  '23514',
  'Publish settings are stored in data_pages__publish_settings',
  'a snapshot switch without config refuses stored embedded settings'
);

select is(
  (
    select snapshot_revision from public.dashboards
    where id = 'd2404001-0000-4000-8000-000000000001'
  ),
  'd2405001-0000-4000-8000-000000000001'::uuid,
  'a refused publish preserves the reader snapshot'
);

select lives_ok(
  $$update public.dashboards
    set snapshot_revision = 'd2405002-0000-4000-8000-000000000002',
        snapshot_transition_kind = null, snapshot_transition_revision = null,
        snapshot_transition_prior_revision = null,
        snapshot_transition_prior_visibility = null,
        snapshot_transition_target_visibility = null,
        config = '{"content": [1]}'
    where id = 'd2404001-0000-4000-8000-000000000001'$$,
  'a snapshot switch with separate settings is accepted'
);

alter table public.dashboards
  disable trigger tr__dashboards__keep_publish_settings_apart;
update public.dashboards
set config = '{"content": [1], "publish_config": {"slices": {}}}'
where id = 'd2404001-0000-4000-8000-000000000001';
alter table public.dashboards
  enable trigger tr__dashboards__keep_publish_settings_apart;

select lives_ok(
  $$update public.dashboards
    set snapshot_revision = snapshot_revision
    where id = 'd2404001-0000-4000-8000-000000000001'$$,
  'an unchanged snapshot with embedded settings is accepted'
);

select is(
  (
    select config from public.dashboards
    where id = 'd2404001-0000-4000-8000-000000000001'
  ),
  '{"content": [1]}'::jsonb,
  'writing an unchanged snapshot keeps publish settings out of page content'
);

-- Embedded settings remain present when the unpublish claim is acquired.
alter table public.dashboards
  disable trigger tr__dashboards__keep_publish_settings_apart;
update public.dashboards
set config = '{"content": [1], "publish_config": {"slices": {}}}'
where id = 'd2404001-0000-4000-8000-000000000001';
alter table public.dashboards
  enable trigger tr__dashboards__keep_publish_settings_apart;

update public.dashboards
set visibility = 'draft',
    snapshot_transition_kind = 'unpublish',
    snapshot_transition_revision = 'd2405003-0000-4000-8000-000000000003',
    snapshot_transition_prior_revision = snapshot_revision,
    snapshot_transition_prior_visibility = visibility
where id = 'd2404001-0000-4000-8000-000000000001';

select is(
  (
    select config from public.dashboards
    where id = 'd2404001-0000-4000-8000-000000000001'
  ),
  '{"content": [1], "publish_config": {"slices": {}}}'::jsonb,
  'the unpublish settlement starts with embedded settings in the page'
);

select lives_ok(
  $$update public.dashboards
    set snapshot_revision = null,
        snapshot_transition_kind = null, snapshot_transition_revision = null,
        snapshot_transition_prior_revision = null,
        snapshot_transition_prior_visibility = null,
        snapshot_transition_target_visibility = null
    where id = 'd2404001-0000-4000-8000-000000000001'$$,
  'unpublish settlement without config accepts embedded settings'
);

select is(
  (
    select snapshot_revision from public.dashboards
    where id = 'd2404001-0000-4000-8000-000000000001'
  ),
  null::uuid,
  'unpublish settlement clears the reader snapshot'
);

select is(
  (
    select config from public.dashboards
    where id = 'd2404001-0000-4000-8000-000000000001'
  ),
  '{"content": [1]}'::jsonb,
  'unpublish settlement keeps publish settings out of page content'
);

select is(
  (
    select settings from public.data_pages__publish_settings
    where data_page_id = 'd2404001-0000-4000-8000-000000000001'
  ),
  '{"version": 1, "slices": {"d2406001-0000-4000-8000-000000000001": {"mode": "queried"}}}'::jsonb,
  'unpublish settlement preserves the separately stored settings'
);
select * from finish();
rollback;
