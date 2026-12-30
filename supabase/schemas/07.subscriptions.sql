-- Numbered after `05.utils.workspace-auth.sql`: the policy below calls
-- `public.util__get_auth_user_workspaces()`, which that file defines.
/** Valid feature plan types for a subscription. */
create type public.subscriptions__feature_plan_type as enum('free', 'basic', 'premium');

create type public.subscriptions__status as enum(
  'incomplete',
  'incomplete_expired',
  'trialing',
  'active',
  'past_due',
  'canceled',
  'unpaid'
);

create type public.subscriptions__update_status as enum('pending', 'completed');

/**
 * One subscription, tying a workspace to its billing manager (the workspace
 * owner) and to the plan limits that workspace is entitled to.
 */
create table public.subscriptions (
  -- Primary key: Avandar subscription row id (not the Polar subscription id).
  id uuid primary key not null default gen_random_uuid(),
  -- Polar subscription id when the subscription is billed through Polar; null
  -- for native free subscriptions that never touched Polar.
  polar_subscription_id uuid,
  -- Workspace this subscription belongs to
  workspace_id uuid not null unique references public.workspaces (id) on update cascade on delete restrict,
  -- User who is the billing manager for this subscription
  subscription_owner_id uuid not null references auth.users (id) on update cascade on delete restrict,
  -- The Polar customer id for this subscription (null when not in Polar,
  -- which is the case for Free subscriptions)
  polar_customer_id uuid,
  -- The Polar customer email for this subscription (null when not in Polar,
  -- which is the case for Free subscriptions)
  polar_customer_email text,
  -- The Polar product id that the user is subscribed to (null when not in
  -- Polar, which is the case for Free subscriptions). A 'product' is
  -- Polar's general term for anything that is purchasable. In our case,
  -- it means a subscription plan.
  polar_product_id uuid,
  -- Timestamp when this row was created
  created_at timestamptz not null default now(),
  -- Timestamp for last update of this row
  updated_at timestamptz not null default now(),
  -- Timestamp of when the subscription started
  started_at timestamptz,
  -- Timestamp of when the subscription ends
  ends_at timestamptz,
  -- Timestamp of when the subscription officially ended. This only gets populated
  -- once the `ends_at` timestamp has elapsed.
  ended_at timestamptz,
  -- Timestamp of when the current period started
  current_period_start timestamptz,
  -- Timestamp of when the current period ends
  current_period_end timestamptz,
  -- The feature plan type of the subscription
  feature_plan_type public.subscriptions__feature_plan_type not null,
  -- The status of the subscription on Polar
  subscription_status public.subscriptions__status not null,
  -- The number of seats that are allowed in this subscription.
  -- This number changes based on the feature plan type. If on a paid plan,
  -- this should be kept in sync with the number of paid seats.
  max_seats_allowed integer not null,
  -- The number of datasets that are allowed in this subscription.
  -- This number changes based on the feature plan type. If on a paid plan,
  -- this should be kept in sync with the number of paid seats.
  -- Use `null` to indicate unlimited.
  max_datasets_allowed integer,
  -- The number of dashboards that are allowed in this subscription.
  -- This number changes based on the feature plan type. If on a paid plan,
  -- this should be kept in sync with the number of paid seats.
  -- Use `null` to indicate unlimited.
  max_dashboards_allowed integer,
  -- The number of shareable dashboards that are allowed in this subscription.
  -- This number changes based on the feature plan type. If on a paid plan,
  -- this should be kept in sync with the number of paid seats.
  -- Use `null` to indicate unlimited.
  max_shareable_dashboards_allowed integer,
  constraint subscriptions_polar_subscription_id_key unique (polar_subscription_id)
);

-- Indexes to improve performance
create index idx_subscriptions__workspace_id on public.subscriptions (workspace_id);

create index idx_subscriptions__subscription_owner_id_workspace_id on public.subscriptions (subscription_owner_id, workspace_id);

-- Enable row level security
alter table public.subscriptions enable row level security;

-- Data API privileges.
--
-- Read-only for the Data API: subscription rows are written by the billing
-- backend under `service_role`, never by a browser.
grant
select
  on table public.subscriptions to authenticated;

grant
select
,
  insert,
update,
delete on table public.subscriptions to service_role;

--------------------------------------------------------------------------------
-- Policies: subscriptions
-- Only SELECT policies have been added.
-- No INSERT, UPDATE, or DELETE policies have been added because we only allow
-- these changes to be made via Edge Functions using a Supabase Admin client.
-- Owner may read own billing row; members may read their workspace subscription.
--------------------------------------------------------------------------------
create policy "User can select subscriptions they own or for their workspace" on public.subscriptions for
select
  to authenticated using (
    -- User can select their own subscriptions
    public.subscriptions.subscription_owner_id = (
      select
        auth.uid ()
    ) or
    -- User can select subscriptions belonging to a workspace they are also in
    -- This allows authenticated users to see the subscription details of their
    -- own workspace.
    public.subscriptions.workspace_id = any (
      array(
        select
          unnest(
            public.util__get_auth_user_workspaces ()
          )
      )
    )
  );
