import { useQuery } from "@avandar/query-hooks";
import { isDefined, makeBucketMap, prop } from "@avandar/utils";
import { APIClient } from "@/clients/APIClient";
import {
  isAnnualPaidSeatsPlan,
  isFreePlan,
  isMonthlyPaidSeatsPlan,
  isMonthlyPayWhatYouWantPlan,
  isSeatBasedPlan,
  makeSubscriptionPlanFromPolarProduct,
} from "@/views/WorkspaceSettingsPage/WorkspaceBillingView/planUtils";
import type {
  SubscriptionPlan,
  SubscriptionPlanGroup,
} from "@/views/WorkspaceSettingsPage/WorkspaceBillingView/SubscriptionPlan.types";
import type { UseQueryResultTuple } from "@avandar/query-hooks";

function _makePlanGroupFromBucket(
  planGroup: readonly SubscriptionPlan[],
): SubscriptionPlanGroup | undefined {
  if (planGroup.some(isFreePlan)) {
    const freePlan = planGroup.find(isFreePlan);
    const payWhatYouWantPlan = planGroup.find(isMonthlyPayWhatYouWantPlan);
    if (freePlan) {
      return {
        type: "free" as const,
        freePlan,
        payWhatYouWantPlan,
        featurePlan: freePlan.featurePlan,
      };
    }
  }
  if (planGroup.some(isSeatBasedPlan)) {
    const monthlyPlan = planGroup.find(isMonthlyPaidSeatsPlan);
    const annualPlan = planGroup.find(isAnnualPaidSeatsPlan);
    if (monthlyPlan && annualPlan) {
      return {
        type: "paid" as const,
        monthlyPlan,
        annualPlan,
        featurePlan: monthlyPlan.featurePlan,
      };
    }
  }
  return undefined;
}

async function _fetchSubscriptionPlanGroups(): Promise<
  SubscriptionPlanGroup[]
> {
  const data = await APIClient.get({
    route: "subscriptions/products",
  });
  const eligiblePlans = data.products
    .map(makeSubscriptionPlanFromPolarProduct)
    .filter(isDefined)
    .filter((plan) => {
      return !plan.isArchived;
    });
  const plansByFeatureGroupType = makeBucketMap(eligiblePlans, {
    keyFn: prop("featurePlan.type"),
  });
  return Array.from(plansByFeatureGroupType.values())
    .map(_makePlanGroupFromBucket)
    .filter(isDefined);
}

/** Provides subscription plans to calling components. */
export function useSubscriptionPlans(): UseQueryResultTuple<
  SubscriptionPlanGroup[]
> {
  return useQuery({
    queryKey: ["subscriptions", "products"],
    queryFn: _fetchSubscriptionPlanGroups,
  });
}
