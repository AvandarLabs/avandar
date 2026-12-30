\set ON_ERROR_STOP on

/**
 * A workspace's monthly address lookup allowance comes from its plan, and
 * its use this month is the sum of this month's daily rows. Members read
 * both through `rpc_workspaces__get_geocoding_allowance`. The plan numbers
 * asserted here are the ones `maxGeocodingLookupsPerMonth` repeats in
 * `shared/config/FeaturePlansConfig.ts`, so the two cannot drift.
 */
begin;

set search_path to extensions, public;

/**
 * Runs a one-value query as the given signed-in user and returns the value
 * as text.
 */
create function pg_temp.query_as (p_user_id uuid, p_sql text) returns text language plpgsql as $$
declare
  v_value text;
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p_user_id, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  execute p_sql into v_value;
  execute 'reset role';
  return v_value;
end;
$$;

/**
 * Runs a statement as the given signed-in user. Returns its error hint, its
 * SQLSTATE when it has no hint, or 'no error'.
 */
create function pg_temp.error_as (p_user_id uuid, p_sql text) returns text language plpgsql as $$
declare
  v_hint text;
  v_state text;
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p_user_id, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  begin
    execute p_sql;
  exception
    when others then
      get stacked diagnostics v_hint = pg_exception_hint, v_state = returned_sqlstate;
      execute 'reset role';
      return coalesce(nullif(v_hint, ''), v_state);
  end;
  execute 'reset role';
  return 'no error';
end;
$$;

insert into auth.users (id, email, aud, role)
values
  ('a1000001-0000-4000-8000-000000000001'::uuid, 'allowance_member@test.dev', 'authenticated', 'authenticated'),
  ('a1000002-0000-4000-8000-000000000002'::uuid, 'allowance_outsider@test.dev', 'authenticated', 'authenticated')
on conflict (id) do nothing;

-- One workspace per plan case. The member owns them all.
insert into public.workspaces (id, owner_id, name, slug)
values
  ('a1100001-0000-4000-8000-000000000001'::uuid, 'a1000001-0000-4000-8000-000000000001'::uuid, 'allowance no plan', 'allowance-no-plan'),
  ('a1100002-0000-4000-8000-000000000002'::uuid, 'a1000001-0000-4000-8000-000000000001'::uuid, 'allowance free', 'allowance-free'),
  ('a1100003-0000-4000-8000-000000000003'::uuid, 'a1000001-0000-4000-8000-000000000001'::uuid, 'allowance basic', 'allowance-basic'),
  ('a1100004-0000-4000-8000-000000000004'::uuid, 'a1000001-0000-4000-8000-000000000001'::uuid, 'allowance premium trial', 'allowance-premium-trial'),
  ('a1100005-0000-4000-8000-000000000005'::uuid, 'a1000001-0000-4000-8000-000000000001'::uuid, 'allowance premium canceled', 'allowance-premium-canceled')
on conflict (id) do nothing;

insert into public.workspace_memberships (id, workspace_id, user_id)
values
  ('a1200001-0000-4000-8000-000000000001'::uuid, 'a1100001-0000-4000-8000-000000000001'::uuid, 'a1000001-0000-4000-8000-000000000001'::uuid),
  ('a1200002-0000-4000-8000-000000000002'::uuid, 'a1100002-0000-4000-8000-000000000002'::uuid, 'a1000001-0000-4000-8000-000000000001'::uuid)
on conflict (id) do nothing;

insert into public.subscriptions (id, workspace_id, subscription_owner_id, feature_plan_type, subscription_status, max_seats_allowed)
values
  ('a1300002-0000-4000-8000-000000000002'::uuid, 'a1100002-0000-4000-8000-000000000002'::uuid, 'a1000001-0000-4000-8000-000000000001'::uuid, 'free'::public.subscriptions__feature_plan_type, 'active'::public.subscriptions__status, 2),
  ('a1300003-0000-4000-8000-000000000003'::uuid, 'a1100003-0000-4000-8000-000000000003'::uuid, 'a1000001-0000-4000-8000-000000000001'::uuid, 'basic'::public.subscriptions__feature_plan_type, 'active'::public.subscriptions__status, 5),
  ('a1300004-0000-4000-8000-000000000004'::uuid, 'a1100004-0000-4000-8000-000000000004'::uuid, 'a1000001-0000-4000-8000-000000000001'::uuid, 'premium'::public.subscriptions__feature_plan_type, 'trialing'::public.subscriptions__status, 10),
  ('a1300005-0000-4000-8000-000000000005'::uuid, 'a1100005-0000-4000-8000-000000000005'::uuid, 'a1000001-0000-4000-8000-000000000001'::uuid, 'premium'::public.subscriptions__feature_plan_type, 'canceled'::public.subscriptions__status, 10);

-- This month's first and last UTC days count. The day before this month and
-- the first day of next month do not. All boundary dates are computed from
-- the current UTC month so the test stays valid on any date.
insert into public.workspaces__geocoding_usage (workspace_id, usage_date, lookup_count)
values
  ('a1100001-0000-4000-8000-000000000001'::uuid, date_trunc('month', now() at time zone 'utc')::date, 30),
  ('a1100001-0000-4000-8000-000000000001'::uuid, (date_trunc('month', now() at time zone 'utc') + interval '1 month' - interval '1 day')::date, 120),
  ('a1100001-0000-4000-8000-000000000001'::uuid, (date_trunc('month', now() at time zone 'utc') - interval '1 day')::date, 400),
  ('a1100001-0000-4000-8000-000000000001'::uuid, (date_trunc('month', now() at time zone 'utc') + interval '1 month')::date, 700),
  ('a1100002-0000-4000-8000-000000000002'::uuid, date_trunc('month', now() at time zone 'utc')::date, 999),
  ('a1100005-0000-4000-8000-000000000005'::uuid, date_trunc('month', now() at time zone 'utc')::date, 50);

select plan (20);

-- 1.
select is (
  public.util__geocoding_monthly_allowance ('a1100001-0000-4000-8000-000000000001'::uuid),
  500,
  'a workspace with no subscription gets the free allowance'
);

-- 2.
select is (
  public.util__geocoding_monthly_allowance ('a1100002-0000-4000-8000-000000000002'::uuid),
  500,
  'an active free plan allows 500 lookups a month'
);

-- 3.
select is (
  public.util__geocoding_monthly_allowance ('a1100003-0000-4000-8000-000000000003'::uuid),
  5000,
  'an active basic plan allows 5,000 lookups a month'
);

-- 4.
select is (
  public.util__geocoding_monthly_allowance ('a1100004-0000-4000-8000-000000000004'::uuid),
  25000,
  'a trialing premium plan allows 25,000 lookups a month'
);

-- 5.
select is (
  public.util__geocoding_monthly_allowance ('a1100005-0000-4000-8000-000000000005'::uuid),
  500,
  'a canceled premium plan falls back to the free allowance'
);

-- 6.
select is (
  public.workspaces__geocoding_usage__used_this_month ('a1100001-0000-4000-8000-000000000001'::uuid),
  150,
  'use this month adds up this month''s days and leaves out other months'
);

-- 7.
select is (
  public.workspaces__geocoding_usage__used_this_month ('a1100003-0000-4000-8000-000000000003'::uuid),
  0,
  'a workspace with no lookups has used none'
);

-- 8.
select is (
  pg_temp.query_as (
    'a1000001-0000-4000-8000-000000000001'::uuid,
    $$select row(monthly_allowance, used_this_month, remaining)::text from public.rpc_workspaces__get_geocoding_allowance ('a1100001-0000-4000-8000-000000000001'::uuid)$$
  ),
  '(500,150,350)',
  'a member reads the allowance, the use this month, and what is left'
);

-- 9.
select is (
  pg_temp.query_as (
    'a1000001-0000-4000-8000-000000000001'::uuid,
    $$select row(monthly_allowance, used_this_month, remaining)::text from public.rpc_workspaces__get_geocoding_allowance ('a1100002-0000-4000-8000-000000000002'::uuid)$$
  ),
  '(500,999,0)',
  'what is left never goes below zero'
);

-- 10.
select is (
  pg_temp.error_as (
    'a1000002-0000-4000-8000-000000000002'::uuid,
    $$select public.rpc_workspaces__get_geocoding_allowance ('a1100001-0000-4000-8000-000000000001'::uuid)$$
  ),
  'workspace_member_required',
  'someone outside the workspace cannot read its allowance'
);

-- 11.
select is (
  pg_temp.query_as (
    'a1000001-0000-4000-8000-000000000001'::uuid,
    $$select count(*) from public.workspaces__geocoding_usage where workspace_id = 'a1100001-0000-4000-8000-000000000001'::uuid$$
  ),
  '4',
  'a member reads their workspace''s daily usage rows'
);

-- 12.
select is (
  pg_temp.query_as (
    'a1000001-0000-4000-8000-000000000001'::uuid,
    $$select count(*) from public.workspaces__geocoding_usage where workspace_id = 'a1100005-0000-4000-8000-000000000005'::uuid$$
  ),
  '0',
  'a member cannot read usage rows from a workspace they do not belong to'
);

-- 13.
select is (
  pg_temp.query_as (
    'a1000002-0000-4000-8000-000000000002'::uuid,
    $$select count(*) from public.workspaces__geocoding_usage$$
  ),
  '0',
  'someone outside the workspace reads no usage rows'
);

-- 14.
select is (
  pg_temp.error_as (
    'a1000001-0000-4000-8000-000000000001'::uuid,
    $$insert into public.workspaces__geocoding_usage (workspace_id, usage_date, lookup_count) values ('a1100001-0000-4000-8000-000000000001'::uuid, (date_trunc('month', now() at time zone 'utc') - interval '2 days')::date, 1)$$
  ),
  '42501',
  'a member cannot insert usage rows for their workspace'
);

-- 15.
select is (
  pg_temp.error_as (
    'a1000001-0000-4000-8000-000000000001'::uuid,
    $$update public.workspaces__geocoding_usage set lookup_count = 0 where workspace_id = 'a1100001-0000-4000-8000-000000000001'::uuid$$
  ),
  '42501',
  'a member cannot update usage rows for their workspace'
);

-- 16.
select is (
  pg_temp.error_as (
    'a1000001-0000-4000-8000-000000000001'::uuid,
    $$delete from public.workspaces__geocoding_usage where workspace_id = 'a1100001-0000-4000-8000-000000000001'::uuid$$
  ),
  '42501',
  'a member cannot delete usage rows for their workspace'
);

-- 17.
select ok (
  not has_function_privilege ('authenticated', 'public.util__geocoding_monthly_allowance(uuid)', 'execute'),
  'signed-in users cannot call the allowance helper directly'
);

-- 18.
select ok (
  not has_function_privilege ('authenticated', 'public.workspaces__geocoding_usage__used_this_month(uuid)', 'execute'),
  'signed-in users cannot call the usage helper directly'
);

-- 19.
select ok (
  has_function_privilege ('service_role', 'public.util__geocoding_monthly_allowance(uuid)', 'execute'),
  'the service role can read a workspace''s allowance'
);

-- 20.
select ok (
  not has_function_privilege ('anon', 'public.rpc_workspaces__get_geocoding_allowance(uuid)', 'execute'),
  'signed-out visitors cannot read an allowance'
);

select * from finish ();

rollback;
