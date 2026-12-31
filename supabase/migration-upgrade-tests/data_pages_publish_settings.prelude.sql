\set ON_ERROR_STOP on

begin;

set search_path to extensions, public;

drop table public.data_pages__publish_settings;
drop trigger tr__dashboards__keep_publish_settings_apart on public.dashboards;
drop function private.dashboards__keep_publish_settings_apart ();

insert into auth.users (id, email, aud, role)
values
  ('d2500001-0000-4000-8000-000000000001', 'd250_person1@test.dev', 'authenticated', 'authenticated');

insert into public.workspaces (id, owner_id, name, slug)
values
  ('d2501001-0000-4000-8000-000000000001', 'd2500001-0000-4000-8000-000000000001', 'Publish settings workspace', 'd250-publish-settings');

insert into public.workspace_memberships (id, workspace_id, user_id)
values
  ('d2502001-0000-4000-8000-000000000001', 'd2501001-0000-4000-8000-000000000001', 'd2500001-0000-4000-8000-000000000001');

insert into public.user_profiles (id, user_id, workspace_id, membership_id, full_name, display_name)
values
  ('d2503001-0000-4000-8000-000000000001', 'd2500001-0000-4000-8000-000000000001', 'd2501001-0000-4000-8000-000000000001', 'd2502001-0000-4000-8000-000000000001', 'Person 1', 'Person 1');

insert into public.dashboards (id, workspace_id, owner_id, owner_profile_id, name, config, updated_at)
values
  ('d2500001-0000-4000-8000-000000000001', 'd2501001-0000-4000-8000-000000000001', 'd2500001-0000-4000-8000-000000000001', 'd2503001-0000-4000-8000-000000000001', 'Saved settings 1', '{"content":[1],"publish_config":{"slices":{"a1b2c3d4_e5f6_4711_8abc_def012345678":{"mode":"custom","columns":["County Name","cases"],"row_filters":[{"id":"x","kind":"enum","column_name":"County Name","values":["Alpine"]},{"id":null,"kind":"range_number","column_name":"cases","min":5,"max":null}]},"b1b2c3d4_e5f647118abc_def012345678":{"mode":"queried"}}}}', '2026-01-01'),
  ('d2500002-0000-4000-8000-000000000002', 'd2501001-0000-4000-8000-000000000001', 'd2500001-0000-4000-8000-000000000001', 'd2503001-0000-4000-8000-000000000001', 'Saved settings 2', '{"content":[2],"publish_config":{"slices":{}}}', '2026-01-01'),
  ('d2500003-0000-4000-8000-000000000003', 'd2501001-0000-4000-8000-000000000001', 'd2500001-0000-4000-8000-000000000001', 'd2503001-0000-4000-8000-000000000001', 'Saved settings 3', '{"content":[3]}', '2026-01-01'),
  ('d2500004-0000-4000-8000-000000000004', 'd2501001-0000-4000-8000-000000000001', 'd2500001-0000-4000-8000-000000000001', 'd2503001-0000-4000-8000-000000000001', 'Saved settings 4', '{"content":[4],"publish_config":{"slices":{"c1b2c3d4_e5f6_4711_8abc_def012345678":{"mode":"all_columns"}}}}', '2026-01-01');
