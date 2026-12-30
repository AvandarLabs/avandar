/**
 * How many address lookups one workspace spent on one UTC day. A
 * workspace's use this month is the sum of the month's rows, and the sum of
 * one day across workspaces is the global daily total. Members read their
 * workspace's rows. Only the service role writes them.
 */
create table public.workspaces__geocoding_usage (
  workspace_id uuid not null references public.workspaces (id) on update cascade on delete cascade,
  usage_date date not null,
  lookup_count integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint workspaces__geocoding_usage__pkey primary key (workspace_id, usage_date),
  constraint workspaces__geocoding_usage__lookup_count_not_negative check (lookup_count >= 0)
);

alter table public.workspaces__geocoding_usage enable row level security;

-- Signed-in users read only. The server counts lookups with the service role.
grant
select
  on table public.workspaces__geocoding_usage to authenticated;

grant
select
,
  insert,
update,
delete on table public.workspaces__geocoding_usage to service_role;

-- Unnest the array helper before `array(...)` so a signed-in user with no
-- workspaces produces `{}` instead of failing to accumulate empty arrays.
create policy "Workspace members can select their workspace's lookup usage" on public.workspaces__geocoding_usage for
select
  to authenticated using (
    public.workspaces__geocoding_usage.workspace_id = any (
      array(
        select
          unnest(
            public.util__get_auth_user_workspaces ()
          )
      )
    )
  );

create trigger tr__workspaces__geocoding_usage__set_updated_at before
update on public.workspaces__geocoding_usage for each row
execute function public.util__set_updated_at ();

/**
 * How many lookups a workspace has spent in the current UTC month, or 0.
 * The allowance RPC and the server's start check subtract it from the
 * monthly allowance.
 */
create or replace function public.workspaces__geocoding_usage__used_this_month (p_workspace_id uuid) returns integer language sql security definer stable
set
  search_path = '' as $$
  select coalesce(sum(daily_usage.lookup_count), 0)::integer
  from public.workspaces__geocoding_usage daily_usage
  where
    daily_usage.workspace_id = p_workspace_id and
    daily_usage.usage_date >= date_trunc('month', now() at time zone 'utc')::date and
    daily_usage.usage_date < (date_trunc('month', now() at time zone 'utc') + interval '1 month')::date;
$$;

-- Service role only. Members read their use through the allowance RPC.
revoke
execute on function public.workspaces__geocoding_usage__used_this_month (uuid)
from
  public,
  anon,
  authenticated,
  service_role;

grant
execute on function public.workspaces__geocoding_usage__used_this_month (uuid) to service_role;
