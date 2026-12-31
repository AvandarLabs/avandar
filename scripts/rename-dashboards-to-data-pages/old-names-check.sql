-- Reads only. Counts rows that still hold a name from before the rename, for
-- example because a tab with the old app saved something after it.
begin transaction read only;

select 'comments' as place, count(*) as old_rows
from public.comments where body::text like '%"gadgetType": "dashboard%'
union all
select 'comment_revisions', count(*)
from public.comment_revisions where body::text like '%"gadgetType": "dashboard%'
union all
select 'workspace_invites', count(*)
from public.workspace_invites where role_overrides::text like '%"app": "dashboards"%'
union all
select 'user_nux_progress', count(*)
from public.user_nux_progress
where tutorial_key = 'first_dashboard'
  or completed_milestones && array['build_dashboard', 'share_dashboard']
union all
select 'usage_analytics_events', count(*)
from public.usage_analytics_events
where event_name like 'dashboard.%'
  or payload ? 'dashboardId'
  -- The values the update rewrites
  or concat_ws(
    ' ',
    payload ->> 'milestoneKey',
    payload ->> 'outcome',
    payload ->> 'pageApp',
    payload ->> 'resourceType',
    payload ->> 'startedAtMilestone',
    payload ->> 'surface'
  ) like '%dashboard%'
order by place;

rollback;
