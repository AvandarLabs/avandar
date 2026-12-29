import { isDefined } from "@avandar/utils";
import { Stack } from "@mantine/core";
import { match } from "ts-pattern";
import { SubscriptionModule } from "$/models/Subscription/SubscriptionModule/SubscriptionModule";
import { BillingPlanCardList } from "@/views/WorkspaceSettingsPage/WorkspaceBillingView/BillingPlanCardList";
import { BillingPlansEmptyState } from "@/views/WorkspaceSettingsPage/WorkspaceBillingView/BillingPlansEmptyState";
import { BillingPortalFooter } from "@/views/WorkspaceSettingsPage/WorkspaceBillingView/BillingPortalFooter";
import { BillingViewHeader } from "@/views/WorkspaceSettingsPage/WorkspaceBillingView/BillingViewHeader";
import { useSubscriptionPlans } from "@/views/WorkspaceSettingsPage/WorkspaceBillingView/useSubscriptionPlans";
import type { Workspace } from "$/models/Workspace/Workspace";
import type {
  SubscriptionPlan,
  SubscriptionPlanGroup,
} from "@/views/WorkspaceSettingsPage/WorkspaceBillingView/SubscriptionPlan.types";

type Props = {
  hideTitle?: boolean;
  hideIntroText?: boolean;
  workspace: Workspace.WithSubscription;
};

function _sortPlanGroupsByPrice(
  groups: readonly SubscriptionPlanGroup[],
): SubscriptionPlanGroup[] {
  return groups.toSorted((planGroupA, planGroupB) => {
    const priceA =
      planGroupA.type === "free"
        ? 0
        : planGroupA.annualPlan.normalizedPricePerSeatPerMonth;
    const priceB =
      planGroupB.type === "free"
        ? 0
        : planGroupB.annualPlan.normalizedPricePerSeatPerMonth;
    return priceA - priceB;
  });
}

function _findCurrentSubscribedPlan({
  sortedPlanGroups,
  subscription,
}: {
  sortedPlanGroups: readonly SubscriptionPlanGroup[];
  subscription: Workspace.WithSubscription["subscription"];
}): SubscriptionPlan | undefined {
  if (!subscription) {
    return undefined;
  }
  const allPlans = sortedPlanGroups.flatMap(
    (planGroup: SubscriptionPlanGroup): SubscriptionPlan[] => {
      return match(planGroup)
        .with({ type: "free" }, (group) => {
          return [group.freePlan, group.payWhatYouWantPlan].filter(isDefined);
        })
        .with({ type: "paid" }, (group) => {
          return [group.monthlyPlan, group.annualPlan];
        })
        .exhaustive();
    },
  );
  return allPlans.find((plan) => {
    return (
      plan.polarProductId === subscription.polarProductId ||
      (SubscriptionModule.isNativeFreeSubscription(subscription) &&
        plan.priceType === "free")
    );
  });
}

/** Renders billing plan comparison cards and portal footer for a workspace. */
export function WorkspaceBillingViewContent({
  hideTitle,
  hideIntroText,
  workspace: currentWorkspace,
}: Props): JSX.Element {
  const [subscriptionPlanGroups = [], isLoadingSubscriptionPlans] =
    useSubscriptionPlans();

  if (isLoadingSubscriptionPlans || subscriptionPlanGroups.length === 0) {
    return (
      <BillingPlansEmptyState
        hideTitle={hideTitle}
        hideIntroText={hideIntroText}
        isLoading={isLoadingSubscriptionPlans}
      />
    );
  }

  const sortedPlanGroups = _sortPlanGroupsByPrice(subscriptionPlanGroups);
  const currentSubscribedPlan = _findCurrentSubscribedPlan({
    sortedPlanGroups,
    subscription: currentWorkspace.subscription,
  });

  return (
    <Stack gap="lg">
      <BillingViewHeader
        hideTitle={hideTitle}
        hideIntroText={hideIntroText}
        currentFeaturePlanName={
          currentSubscribedPlan?.featurePlan.metadata.featurePlanName
        }
      />
      <BillingPlanCardList
        planGroups={sortedPlanGroups}
        workspace={currentWorkspace}
        currentSubscribedPlan={currentSubscribedPlan}
      />
      {currentWorkspace.subscription &&
      currentSubscribedPlan?.priceType !== "free" ? (
        <BillingPortalFooter />
      ) : null}
    </Stack>
  );
}
