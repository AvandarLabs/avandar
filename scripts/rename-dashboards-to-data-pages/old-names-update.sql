-- The data part of the rename migration once more, for rows that a tab with
-- the old app saved after it. Running it again changes nothing.
begin;

set local lock_timeout = '3s';

-- Saved values that hold the old names
--
-- Nobody edited anything, so the triggers that record an edit are off.
alter table public.comments disable trigger user;

alter table public.workspace_invites disable trigger user;

alter table public.user_nux_progress disable trigger user;

-- A comment saved after the change has no `comment_gadget_refs` row, because
-- the old gadget type is not one any more. This trigger stays on, so that
-- rewriting the body records what the comment mentions.
alter table public.comments enable trigger tr__comments__sync_gadget_refs;

-- What a comment mentions. The same characters typed by a person are stored
-- with escaped quotes, so they never match.
update public.comments
set
  body = replace(
    replace(body::text, '"gadgetType": "dashboard"', '"gadgetType": "data_page"'),
    '"gadgetType": "dashboard_tile"',
    '"gadgetType": "data_page_tile"'
  )::jsonb
where
  body::text like '%"gadgetType": "dashboard%';

update public.comment_revisions
set
  body = replace(
    replace(body::text, '"gadgetType": "dashboard"', '"gadgetType": "data_page"'),
    '"gadgetType": "dashboard_tile"',
    '"gadgetType": "data_page_tile"'
  )::jsonb
where
  body::text like '%"gadgetType": "dashboard%';

-- The roles an invited person gets
update public.workspace_invites
set
  role_overrides = replace(role_overrides::text, '"app": "dashboards"', '"app": "data_pages"')::jsonb
where
  role_overrides::text like '%"app": "dashboards"%';

-- The tutorial and its steps. A tab with the old app does not find a person's
-- progress and starts a second row under the old name. The row under the new
-- name holds the progress, so the added one goes.
delete from public.user_nux_progress old_row
where
  old_row.tutorial_key = 'first_dashboard' and
  exists (
    select
      1
    from
      public.user_nux_progress current_row
    where
      current_row.user_id = old_row.user_id and
      current_row.tutorial_key = 'first_data_page'
  );

update public.user_nux_progress
set
  tutorial_key = replace(tutorial_key, 'first_dashboard', 'first_data_page'),
  completed_milestones = array_replace(
    array_replace(completed_milestones, 'build_dashboard', 'build_data_page'),
    'share_dashboard',
    'share_data_page'
  )
where
  tutorial_key = 'first_dashboard' or
  completed_milestones && array['build_dashboard', 'share_dashboard'];

alter table public.comments enable trigger user;

alter table public.workspace_invites enable trigger user;

alter table public.user_nux_progress enable trigger user;

-- Usage events, so that reports do not split in two
update public.usage_analytics_events
set
  event_name = regexp_replace(event_name, '^dashboard\.', 'data_page.'),
  payload = case jsonb_typeof(payload)
    when 'object' then (
      select
        coalesce(
          jsonb_object_agg(
            case detail.key
              when 'dashboardId' then 'dataPageId'
              else detail.key
            end,
            case
              when detail.key in (
                'milestoneKey',
                'outcome',
                'pageApp',
                'resourceType',
                'startedAtMilestone',
                'surface'
              ) then replace(detail.value::text, 'dashboard', 'data_page')::jsonb
              else detail.value
            end
          ),
          '{}'::jsonb
        )
      from
        jsonb_each(payload) as detail
    )
    else payload
  end
where
  event_name like 'dashboard.%' or
  payload::text like '%dashboard%';

commit;
