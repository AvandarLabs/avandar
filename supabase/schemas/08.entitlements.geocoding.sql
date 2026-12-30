/**
 * How many address lookups a workspace may spend each UTC month.
 *
 * Three values here are duplicated from TypeScript because Postgres cannot
 * call into it. They are pinned by pgTAP and by vitest, and must be changed
 * in step with `maxGeocodingLookupsPerMonth` in
 * `shared/config/FeaturePlansConfig.ts`:
 *
 *   free 500, basic 5000, premium 25000
 *
 * A missing subscription, or one that is neither active nor trialing, gets
 * the free allowance, the same rule
 * `util__workspace_max_shareable_dashboards` follows.
 *
 * @returns The monthly allowance, never null.
 */
create or replace function public.util__geocoding_monthly_allowance (p_workspace_id uuid) returns integer language plpgsql security definer stable
set
  search_path = '' as $$
declare
  v_free_allowance constant integer := 500;
  v_basic_allowance constant integer := 5000;
  v_premium_allowance constant integer := 25000;
  v_status public.subscriptions__status;
  v_plan public.subscriptions__feature_plan_type;
begin
  select s.subscription_status, s.feature_plan_type
  into v_status, v_plan
  from public.subscriptions s
  where s.workspace_id = p_workspace_id
  limit 1;

  if v_status is null or
    v_status not in ('active'::public.subscriptions__status,
                     'trialing'::public.subscriptions__status) then
    return v_free_allowance;
  end if;

  return case v_plan
    when 'premium'::public.subscriptions__feature_plan_type then v_premium_allowance
    when 'basic'::public.subscriptions__feature_plan_type then v_basic_allowance
    else v_free_allowance
  end;
end;
$$;

-- Service role only, and a `security definer` read of a billing row the
-- caller may not be able to select.
revoke
execute on function public.util__geocoding_monthly_allowance (uuid)
from
  public,
  anon,
  authenticated,
  service_role;

grant
execute on function public.util__geocoding_monthly_allowance (uuid) to service_role;
