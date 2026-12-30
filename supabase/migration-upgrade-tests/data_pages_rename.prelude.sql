-- Rows as they are before the rename, one of every kind that holds a name.
insert into auth.users (id, email, aud, role)
values
  ('d3000001-0000-4000-8000-000000000001', 'rename_owner@test.dev', 'authenticated', 'authenticated'),
  ('d3000002-0000-4000-8000-000000000002', 'rename_editor@test.dev', 'authenticated', 'authenticated'),
  ('d3000003-0000-4000-8000-000000000003', 'rename_outsider@test.dev', 'authenticated', 'authenticated');

insert into public.workspaces (id, owner_id, name, slug)
values
  ('d3100001-0000-4000-8000-000000000001', 'd3000001-0000-4000-8000-000000000001', 'rename ws', 'rename-ws'),
  ('d3100002-0000-4000-8000-000000000002', 'd3000003-0000-4000-8000-000000000003', 'rename other', 'rename-other');

insert into public.workspace_memberships (id, workspace_id, user_id, role_group_id)
select
  seed.id, seed.workspace_id, seed.user_id,
  (select g.id from public.role_groups g where g.workspace_id = seed.workspace_id order by g.name limit 1)
from (
  values
    ('d3200001-0000-4000-8000-000000000001'::uuid, 'd3100001-0000-4000-8000-000000000001'::uuid, 'd3000001-0000-4000-8000-000000000001'::uuid),
    ('d3200002-0000-4000-8000-000000000002'::uuid, 'd3100001-0000-4000-8000-000000000001'::uuid, 'd3000002-0000-4000-8000-000000000002'::uuid),
    ('d3200003-0000-4000-8000-000000000003'::uuid, 'd3100002-0000-4000-8000-000000000002'::uuid, 'd3000003-0000-4000-8000-000000000003'::uuid)
) as seed (id, workspace_id, user_id);

insert into public.user_profiles (id, user_id, workspace_id, membership_id, full_name, display_name)
values
  ('d3300001-0000-4000-8000-000000000001', 'd3000001-0000-4000-8000-000000000001', 'd3100001-0000-4000-8000-000000000001', 'd3200001-0000-4000-8000-000000000001', 'Owner', 'Owner'),
  ('d3300002-0000-4000-8000-000000000002', 'd3000002-0000-4000-8000-000000000002', 'd3100001-0000-4000-8000-000000000001', 'd3200002-0000-4000-8000-000000000002', 'Editor', 'Editor');

insert into public.subscriptions (workspace_id, subscription_owner_id, feature_plan_type, subscription_status, max_seats_allowed, max_dashboards_allowed, max_shareable_dashboards_allowed)
values ('d3100001-0000-4000-8000-000000000001', 'd3000001-0000-4000-8000-000000000001', 'free', 'active', 5, 5, 7);

insert into public.dashboards (id, workspace_id, owner_id, owner_profile_id, name, slug, config, is_restricted, updated_at)
select
  ('d340000' || n || '-0000-4000-8000-00000000000' || n)::uuid,
  'd3100001-0000-4000-8000-000000000001', 'd3000001-0000-4000-8000-000000000001', 'd3300001-0000-4000-8000-000000000001',
  'Page ' || n, 'rename-page-' || n, jsonb_build_object('content', jsonb_build_array(n), 'root', '{"note": "my dashboard"}'::jsonb), n = 1, '2026-01-01'
from generate_series(1, 5) as n;

-- 1 private draft, 2 inside the workspace, 3 public, 4 a publish that has
-- started, 5 an unpublish that has started
alter table public.dashboards disable trigger user;

update public.dashboards set visibility = 'workspace', snapshot_revision = 'd3500002-0000-4000-8000-000000000002' where id = 'd3400002-0000-4000-8000-000000000002';
update public.dashboards set visibility = 'public', snapshot_revision = '00000000-0000-0000-0000-000000000000' where id = 'd3400003-0000-4000-8000-000000000003';
update public.dashboards
set snapshot_transition_kind = 'publish', snapshot_transition_revision = 'd3500004-0000-4000-8000-000000000004',
  snapshot_transition_prior_visibility = 'draft', snapshot_transition_target_visibility = 'public'
where id = 'd3400004-0000-4000-8000-000000000004';
update public.dashboards
set snapshot_revision = 'd3500005-0000-4000-8000-000000000005', snapshot_transition_kind = 'unpublish',
  snapshot_transition_revision = 'd3500006-0000-4000-8000-000000000006',
  snapshot_transition_prior_revision = 'd3500005-0000-4000-8000-000000000005', snapshot_transition_prior_visibility = 'public'
where id = 'd3400005-0000-4000-8000-000000000005';

alter table public.dashboards enable trigger user;

insert into public.data_pages__publish_settings (data_page_id, settings, updated_at)
values ('d3400003-0000-4000-8000-000000000003', '{"version": 1, "slices": {"d3600001-0000-4000-8000-000000000001": {"mode": "queried"}}}', '2026-01-01');

insert into public.resource_shares (workspace_id, resource_type, resource_id, principal_type, principal_id, role)
values
  ('d3100001-0000-4000-8000-000000000001', 'dashboard', 'd3400002-0000-4000-8000-000000000002', 'user', 'd3000002-0000-4000-8000-000000000002', 'editor');

insert into public.workspace_invites (workspace_id, invited_by, email, role, role_overrides, invite_status, updated_at)
values (
  'd3100001-0000-4000-8000-000000000001', 'd3000001-0000-4000-8000-000000000001', 'rename_invited@test.dev', 'member',
  '[{"app": "data_sources", "role": "viewer"}, {"app": "dashboards", "role": "admin"}]', 'pending', '2026-01-01'
);

insert into public.user_nux_progress (user_id, status, completed_milestones, updated_at)
values
  ('d3000001-0000-4000-8000-000000000001', 'completed', array['import_data', 'build_dashboard', 'share_dashboard'], '2026-01-01'),
  ('d3000002-0000-4000-8000-000000000002', 'not_started', '{}', '2026-01-01');

insert into public.concepts (id, owner_id, workspace_id, name, allow_manual_creation, default_status_id)
values ('d3700001-0000-4000-8000-000000000001', 'd3000001-0000-4000-8000-000000000001', 'd3100001-0000-4000-8000-000000000001', 'rename concept', true, 'd37f0001-0000-4000-8000-000000000001');

insert into public.concept_statuses (id, workspace_id, concept_id, name, color, position)
values ('d37f0001-0000-4000-8000-000000000001', 'd3100001-0000-4000-8000-000000000001', 'd3700001-0000-4000-8000-000000000001', 'Open', '#40c057', 0);

insert into public.individuals (id, workspace_id, name, concept_id, external_id)
values ('d3800001-0000-4000-8000-000000000001', 'd3100001-0000-4000-8000-000000000001', 'Case', 'd3700001-0000-4000-8000-000000000001', 'rename-1');

select set_config('request.jwt.claims', '{"sub":"d3000001-0000-4000-8000-000000000001","role":"authenticated"}', true);

-- The second text looks like a stored mention, but a person typed it
insert into public.comments (id, workspace_id, individual_id, author_user_id, body, body_text)
values (
  'd3900001-0000-4000-8000-000000000001', 'd3100001-0000-4000-8000-000000000001', 'd3800001-0000-4000-8000-000000000001', 'd3000001-0000-4000-8000-000000000001',
  '{"type": "doc", "content": [{"type": "paragraph", "content": [{"type": "text", "text": "First dashboard"}]}, {"type": "gadgetLink", "attrs": {"gadgetType": "dashboard", "gadgetId": "d3400002-0000-4000-8000-000000000002", "subId": null}}]}',
  'First'
);
update public.comments
set
  body = '{"type": "doc", "content": [{"type": "paragraph", "content": [{"type": "text", "text": "\"gadgetType\": \"dashboard\""}, {"type": "gadgetLink", "attrs": {"gadgetType": "dashboard", "gadgetId": "d3400002-0000-4000-8000-000000000002", "subId": null}}, {"type": "gadgetLink", "attrs": {"gadgetType": "map", "gadgetId": "d3400002-0000-4000-8000-000000000002", "subId": null}}]}, {"type": "gadgetEmbed", "attrs": {"gadgetType": "dashboard_tile", "gadgetId": "d3400003-0000-4000-8000-000000000003", "subId": "DataViz-abc"}}]}',
  body_text = 'Second'
where id = 'd3900001-0000-4000-8000-000000000001';

insert into public.usage_analytics_events (workspace_id, user_id, event_name, app, payload)
values
  ('d3100001-0000-4000-8000-000000000001', 'd3000001-0000-4000-8000-000000000001', 'dashboard.published', 'dashboards', '{"dashboardId": "d3400003-0000-4000-8000-000000000003", "visibility": "public", "blockCount": 3}'),
  ('d3100001-0000-4000-8000-000000000001', 'd3000001-0000-4000-8000-000000000001', 'query.failed', 'dashboards', '{"surface": "dashboard_block", "errorMessage": "column dashboard does not exist"}'),
  ('d3100001-0000-4000-8000-000000000001', 'd3000001-0000-4000-8000-000000000001', 'chat.message_sent', 'dashboards', '{"pageApp": "dashboards", "promptChars": 9}'),
  ('d3100001-0000-4000-8000-000000000001', 'd3000001-0000-4000-8000-000000000001', 'chat.turn_completed', null, '{"outcome": "dashboard_block"}'),
  ('d3100001-0000-4000-8000-000000000001', 'd3000001-0000-4000-8000-000000000001', 'nux.milestone_completed', null, '{"milestoneKey": "build_dashboard"}'),
  ('d3100001-0000-4000-8000-000000000001', 'd3000001-0000-4000-8000-000000000001', 'nux.started', null, '{"startedAtMilestone": "share_dashboard"}'),
  ('d3100001-0000-4000-8000-000000000001', 'd3000001-0000-4000-8000-000000000001', 'resource.ownership_transferred', 'dashboards', '{"resourceType": "dashboard"}'),
  ('d3100001-0000-4000-8000-000000000001', 'd3000001-0000-4000-8000-000000000001', 'query.ran', 'data_explorer', null);

-- The same three files in both folders: a file of page 2 inside the workspace,
-- of public page 3, and a map of page 3
insert into storage.objects (bucket_id, name, owner)
select file.bucket_id, folder.name || '/' || file.path, 'd3000001-0000-4000-8000-000000000001'
from
  (values ('dashboards'), ('data-pages')) as folder (name)
  cross join (
    values
      ('published-private', 'd3400002-0000-4000-8000-000000000002/revisions/d3500002-0000-4000-8000-000000000002/datasets/d3600001-0000-4000-8000-000000000001.parquet'),
      ('published', 'd3400003-0000-4000-8000-000000000003/datasets/d3600001-0000-4000-8000-000000000001.parquet'),
      ('published', 'd3400003-0000-4000-8000-000000000003/revisions/00000000-0000-0000-0000-000000000000/maps/d3600002-0000-4000-8000-000000000002.json')
  ) as file (bucket_id, path);

/** The folders someone can open files in, such as `data-pages:3`. */
create or replace function pg_temp.read_folders (p_role text, p_user_id text) returns text language plpgsql as $$
declare
  v_folders text;
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p_user_id, 'role', p_role)::text, true);
  execute format('set local role %I', p_role);
  select string_agg(found.folder || ':' || found.num_files, ' ' order by found.folder)
  into v_folders
  from (
    select split_part(name, '/', 1) as folder, count(*) as num_files
    from storage.objects
    where name like '%/d340000%' group by 1
  ) as found;
  reset role;
  return coalesce(v_folders, 'none');
end;
$$;

create or replace function pg_temp.check_folders (p_open_folder text) returns void language plpgsql as $$
declare
  v_seen text := concat_ws(
    ', ',
    'visitor ' || pg_temp.read_folders('anon', null),
    'member ' || pg_temp.read_folders('authenticated', 'd3000002-0000-4000-8000-000000000002'),
    'outsider ' || pg_temp.read_folders('authenticated', 'd3000003-0000-4000-8000-000000000003')
  );
  v_expected text := format(
    'visitor %1$s:2, member %1$s:3, outsider %1$s:2', p_open_folder
  );
begin
  if v_seen <> v_expected then
    raise exception 'files can be opened by: %. Expected: %', v_seen, v_expected;
  end if;
end;
$$;

set constraints all immediate;

/** Every row this rename can touch, as JSON, so nothing changes unnoticed. */
create or replace function pg_temp.read_rows () returns table (source text, id text, row_data jsonb) language plpgsql as $$
declare
  v_source text;
begin
  foreach v_source in array array[
    case when to_regclass('public.dashboards') is null then 'data_pages' else 'dashboards' end,
    'activity_events', 'comment_gadget_refs', 'comment_revisions', 'comments', 'data_pages__publish_settings',
    'resource_shares', 'role_group_app_roles', 'subscriptions', 'usage_analytics_events', 'user_nux_progress', 'workspace_invites'
  ]
  loop
    return query execute format(
      'select %L::text, md5(to_jsonb(t)::text), to_jsonb(t) from public.%I t', replace(v_source, 'dashboards', 'data_pages'), v_source
    );
  end loop;
end;
$$;

create temp table rows_before as
select source, row_data from pg_temp.read_rows ();

select pg_temp.check_folders ('dashboards');
