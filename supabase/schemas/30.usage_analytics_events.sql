/**
 * Product-instrumentation events for first-party analytics. They stay inside
 * our own Postgres so we ship no telemetry to a third party, and so workspaces
 * holding sensitive data do not have to trust an external analytics vendor.
 *
 * Rows are intentionally not editable. The only valid operation is INSERT by an
 * authenticated workspace member, scoped to a workspace they belong to, and
 * reads are restricted to workspace owners by RLS. There is no platform-admin
 * concept: account-level rows, where `workspace_id` is null, are readable only
 * with the service role, which is how the reporting views in the `analytics`
 * schema are queried.
 */
create table public.usage_analytics_events (
  id uuid primary key default gen_random_uuid(),
  -- The workspace the event is scoped to. Most events have a workspace. A
  -- few (signup, login) may not and may be NULL.
  workspace_id uuid references public.workspaces (id) on update cascade on delete cascade,
  -- The user that triggered the event. NULL for anonymous public dashboard
  -- views.
  user_id uuid references auth.users (id) on update cascade on delete set null,
  -- Short, stable event name. Examples: `dataset.imported`, `query.ran`,
  -- `dashboard.published`, `chat.message_sent`. Keep names stable so we
  -- can group by `event_name` over time.
  event_name text not null,
  -- Optional app surface where the event originated (data_sources,
  -- data_explorer, dashboards, gis, case_types, case_records, settings). Null
  -- for events that aren't bound to a specific app surface.
  app public.app_type,
  -- Optional free-form JSON payload. Keep payloads small and scrubbed of
  -- PII. RLS allows anything that lands here to be readable by workspace
  -- owners.
  payload jsonb,
  created_at timestamptz not null default now(),
  -- Funnel stage this event belongs to. Never set by callers: the
  -- `tr__usage_analytics_events__set_category` trigger overwrites whatever was
  -- passed with `util__analytics_event_category(event_name)`, so reporting can
  -- trust that this column always agrees with `event_name`. The default exists
  -- for two reasons: adding a NOT NULL column to a table with existing rows
  -- needs one, and an insert still succeeds if the trigger is ever dropped.
  event_category public.usage_analytics_events__category not null default 'other',
  -- Which runtime emitted the row. Every writer sets this explicitly:
  -- `AnalyticsClient` sends `web` or `desktop`, the edge helper sends
  -- `server`, and `util__log_analytics_event` sends `db`. The `web` default
  -- correctly backfills every row written before this column existed, all of
  -- which came from the browser client (the only writer at the time).
  client public.usage_analytics_events__client not null default 'web',
  -- Build version of the emitting app, for correlating a regression with a
  -- release. Null for `db` and `server` rows, which have no build version.
  app_version text,
  -- Git build identity of the emitting build (`<40-hex-sha>`,
  -- `<40-hex-sha>-dirty`, or `local-unknown`), for tracing an event back to
  -- the source revision that produced it. Null for `db` rows and writers
  -- that omit build identity.
  build_id text,
  constraint usage_analytics_events__build_id_valid check (
    build_id is null or
    build_id = 'local-unknown' or
    build_id ~ '^[0-9a-f]{40}(-dirty)?$'
  )
);

create index usage_analytics_events__workspace_id__created_at_idx on public.usage_analytics_events (workspace_id, created_at desc);

create index usage_analytics_events__event_name__created_at_idx on public.usage_analytics_events (event_name, created_at desc);

create index usage_analytics_events__event_category__created_at_idx on public.usage_analytics_events (event_category, created_at desc);

alter table public.usage_analytics_events enable row level security;

-- Browser-authenticated clients may set only event fields. Database-owned
-- identity, time, and category columns keep their defaults or trigger values.
-- The INSERT grant is column-scoped rather than table-level because a
-- table-level INSERT would let a caller backdate events, set their own
-- `event_category`, and pollute time-series reporting.
--
-- `id`, `created_at`, and `event_category` are deliberately absent from the
-- list: a column left out of a column-scoped grant cannot be written at all.
grant insert (
  workspace_id,
  user_id,
  event_name,
  app,
  payload,
  client,
  app_version,
  build_id
) on public.usage_analytics_events to authenticated;

-- SELECT is table-level, stated here alongside the column-level INSERT above
-- so this table's whole privilege story stays in one place. The "Workspace
-- managers can SELECT analytics events" policy below narrows it to a caller's
-- own workspaces.
--
-- No UPDATE or DELETE for any Data API role: an event is an immutable fact, and
-- the only writer is the column-scoped INSERT above.
grant
select
  on table public.usage_analytics_events to authenticated;

grant
select
,
  insert,
update,
delete on table public.usage_analytics_events to service_role;

-- INSERT: authenticated clients may record only browser-owned event names as
-- themselves. Database and server emitters use privileged writers that bypass
-- this policy. A nullable workspace remains valid for client events emitted
-- before a workspace is available; when present, membership is mandatory.
create policy "Authenticated users can INSERT analytics events for workspaces they belong to" on public.usage_analytics_events for insert to authenticated
with
  check (
    user_id = (
      select
        auth.uid ()
    ) and
    client in ('web', 'desktop') and
    event_name in (
      'dataset.imported',
      'query.ran',
      'query.failed',
      'dashboard.published',
      'dashboard.share_settings_updated',
      'dashboard.block_added_via_chat',
      'dashboard.filter_changed',
      'dashboard.pdf_export_opened',
      'dashboard.pdf_exported',
      'chat.message_sent',
      'chat.sql_generated',
      'nux.started',
      'nux.milestone_completed',
      'nux.dismissed',
      'nux.completed',
      'nux.restarted'
    ) and
    (
      workspace_id is null or
      exists (
        select
          1
        from
          public.workspace_memberships m
        where
          m.workspace_id = usage_analytics_events.workspace_id and
          m.user_id = (
            select
              auth.uid ()
          )
      )
    )
  );

-- SELECT: workspace owners and Settings Admins can read events for their
-- workspaces. This powers the workspace usage admin panel and the private
-- resource ownership-transfer audit trail: a Settings Admin who is not the
-- workspace owner performs transfers and must be able to read the record.
create policy "Workspace managers can SELECT analytics events for their workspaces" on public.usage_analytics_events for
select
  to authenticated using (
    workspace_id is not null and
    public.util__can_manage_workspace_settings (
      public.usage_analytics_events.workspace_id
    )
  );

/**
 * Maps a stable event name to its funnel stage. This is the single source of
 * truth for `usage_analytics_events.event_category`, and
 * `tr__usage_analytics_events__set_category` is its only caller.
 *
 * The mapping lives in SQL rather than in the TypeScript event registry because
 * Postgres triggers emit many of these events and cannot read TypeScript. The
 * registry at `shared/analytics/analyticsEvents/analyticsEvents.ts` mirrors it
 * for developer reference, and a Vitest drift guard fails if the two disagree.
 *
 * @param p_event_name The event's stable name.
 * @returns The event's funnel stage. An unknown name returns `other` rather
 *   than raising, because recording analytics must never reject a user action.
 */
create or replace function public.util__analytics_event_category (p_event_name text) returns public.usage_analytics_events__category as $$
  select (
    case p_event_name
      -- acquisition
      when 'user.registered' then 'acquisition'
      when 'user.email_confirmed' then 'acquisition'
      -- activation
      when 'workspace.created' then 'activation'
      when 'dataset.imported' then 'activation'
      when 'query.ran' then 'activation'
      when 'dashboard.published' then 'activation'
      -- Every nux event is an activation-funnel signal, including the two
      -- negative ones: a dismissal is a drop-off inside activation, and a
      -- restart is a re-entry into it. Filing them elsewhere would split one
      -- funnel across two categories.
      when 'nux.started' then 'activation'
      when 'nux.milestone_completed' then 'activation'
      when 'nux.dismissed' then 'activation'
      when 'nux.completed' then 'activation'
      when 'nux.restarted' then 'activation'
      -- engagement
      when 'user.signed_in' then 'engagement'
      when 'chat.message_sent' then 'engagement'
      when 'chat.sql_generated' then 'engagement'
      when 'chat.turn_completed' then 'engagement'
      when 'chat.turn_failed' then 'engagement'
      when 'dashboard.block_added_via_chat' then 'engagement'
      when 'dashboard.filter_changed' then 'engagement'
      when 'dashboard.share_settings_updated' then 'engagement'
      when 'dashboard.pdf_export_opened' then 'engagement'
      when 'dashboard.pdf_exported' then 'engagement'
      when 'query.failed' then 'engagement'
      -- expansion
      when 'workspace.invite_sent' then 'expansion'
      when 'workspace.invite_accepted' then 'expansion'
      when 'member.removed' then 'expansion'
      when 'dashboard.public_viewed' then 'expansion'
      -- Deletions are shrink signals, and `expansion` is the only category
      -- that models the account shrinking (see the enum's own comment, and
      -- `member.removed` above). Filing them under `engagement` would inflate
      -- engagement with churn.
      when 'dataset.deleted' then 'expansion'
      when 'dashboard.deleted' then 'expansion'
      -- revenue
      when 'subscription.created' then 'revenue'
      when 'subscription.plan_changed' then 'revenue'
      when 'subscription.status_changed' then 'revenue'
      else 'other'
    end
  )::public.usage_analytics_events__category;
$$ language sql immutable;

-- `authenticated` (and `service_role` where it writes) because the
-- SECURITY INVOKER trigger that calls this runs as whoever ran the
-- statement, so that role needs EXECUTE on the callee as well.
revoke
execute on function public.util__analytics_event_category (text)
from
  public,
  anon,
  authenticated,
  service_role;

grant
execute on function public.util__analytics_event_category (text) to authenticated;

grant
execute on function public.util__analytics_event_category (text) to service_role;

/**
 * Forces `event_category` to agree with `event_name`.
 *
 * Runs BEFORE INSERT for two reasons: it satisfies the column's NOT NULL
 * constraint when a caller omits the value, and it deliberately overwrites a
 * caller-supplied value. Reporting groups by this column, so it must never
 * disagree with the event name, and no client is trusted to get it right.
 */
create or replace function public.usage_analytics_events__set_category () returns trigger as $$
begin
  new.event_category := public.util__analytics_event_category(new.event_name);
  return new;
end;
$$ language plpgsql;

-- Trigger-only. The trigger machinery does not consult EXECUTE, so no
-- Data API role needs a grant for the trigger to fire.
revoke
execute on function public.usage_analytics_events__set_category ()
from
  public,
  anon,
  authenticated,
  service_role;

create trigger tr__usage_analytics_events__set_category before insert on public.usage_analytics_events for each row
execute function public.usage_analytics_events__set_category ();

/**
 * Records an analytics event from a Postgres trigger. Triggers must call this
 * rather than inserting directly.
 *
 * `client` is always `db` and `app_version` is always null, set here rather
 * than accepted as parameters so that no caller can get them wrong.
 * `tr__usage_analytics_events__set_category` sets `event_category`.
 *
 * Never raises. Recording analytics must never roll back the write that
 * triggered it (a signup, an invite, a subscription change), so a failed insert
 * is swallowed in a subtransaction and only that insert is rolled back.
 *
 * SECURITY DEFINER is required to insert past RLS from a trigger, so EXECUTE is
 * revoked from every client-reachable role. Left callable, any authenticated
 * user could forge events for another user or workspace through PostgREST.
 *
 * @param p_event_name Stable event name; see `util__analytics_event_category`.
 * @param p_workspace_id Workspace the event belongs to, or null.
 * @param p_user_id User who triggered the event, or null.
 * @param p_app App surface, or null when the event is not bound to one.
 * @param p_payload Small, PII-free JSON payload, or null.
 */
create or replace function public.util__log_analytics_event (
  p_event_name text,
  p_workspace_id uuid default null,
  p_user_id uuid default null,
  p_app public.app_type default null,
  p_payload jsonb default null
) returns void as $$
begin
  insert into public.usage_analytics_events (
    event_name,
    workspace_id,
    user_id,
    app,
    payload,
    client
  ) values (
    p_event_name,
    p_workspace_id,
    p_user_id,
    p_app,
    p_payload,
    'db'
  );
exception
  when others then
    null;
end;
$$ language plpgsql security definer
set
  search_path = '';

revoke
execute on function public.util__log_analytics_event (
  text,
  uuid,
  uuid,
  public.app_type,
  jsonb
)
from
  public,
  anon,
  authenticated;
