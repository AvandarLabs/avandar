import { Group } from "@mantine/core";
import { PlanCard } from "@/views/WorkspaceSettingsPage/WorkspaceBillingView/PlanCard/PlanCard";
import type { Workspace } from "$/models/Workspace/Workspace";
import type {
  SubscriptionPlan,
  SubscriptionPlanGroup,
} from "@/views/WorkspaceSettingsPage/WorkspaceBillingView/SubscriptionPlan.types";
import type { ReactNode } from "react";

type Props = {
  planGroups: readonly SubscriptionPlanGroup[];
  workspace: Workspace.WithSubscription;
  currentSubscribedPlan: SubscriptionPlan | undefined;
};

/** Horizontal row of plan comparison cards for WorkspaceBillingViewContent. */
export function BillingPlanCardList({
  planGroups,
  workspace,
  currentSubscribedPlan,
}: Props): ReactNode {
  return (
    <Group align="stretch" wrap="nowrap" gap="lg">
      {planGroups.map((planGroup) => {
        return planGroup.type === "free" ? (
          <PlanCard
            key={planGroup.featurePlan.type}
            type="free"
            planGroup={planGroup}
            workspaceId={workspace.id}
            workspaceSlug={workspace.slug}
            currentSubscription={workspace.subscription}
            currentSubscribedPlan={currentSubscribedPlan}
            defaultVariant={planGroup.payWhatYouWantPlan ? "custom" : "free"}
          />
        ) : (
          <PlanCard
            key={planGroup.featurePlan.type}
            type="paid"
            planGroup={planGroup}
            workspaceId={workspace.id}
            workspaceSlug={workspace.slug}
            currentSubscription={workspace.subscription}
            currentSubscribedPlan={currentSubscribedPlan}
            defaultVariant="year"
          />
        );
      })}
    </Group>
  );
}
