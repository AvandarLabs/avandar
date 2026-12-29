import { useLingui } from "@lingui/react/macro";
import { Button, Card, Stack } from "@mantine/core";
import { useState } from "react";
import { SubscriptionModule } from "$/models/Subscription/SubscriptionModule/SubscriptionModule";
import { PlanCardHeader } from "@/views/WorkspaceSettingsPage/WorkspaceBillingView/PlanCard/PlanCardHeader";
import { PlanCardPricingSection } from "@/views/WorkspaceSettingsPage/WorkspaceBillingView/PlanCard/PlanCardPricingSection";
import { useSelectPlanAction } from "@/views/WorkspaceSettingsPage/WorkspaceBillingView/PlanCard/useSelectPlanAction";
import { PlanFeatures } from "@/views/WorkspaceSettingsPage/WorkspaceBillingView/PlanFeatures";
import { calculateYearlyDiscount } from "@/views/WorkspaceSettingsPage/WorkspaceBillingView/planUtils";
import type { Workspace } from "$/models/Workspace/Workspace";
import type {
  FreePlanVariants,
  FreeSubscriptionPlanGroup,
  PaidPlanVariants,
  PaidSubscriptionPlanGroup,
  SubscriptionPlan,
} from "@/views/WorkspaceSettingsPage/WorkspaceBillingView/SubscriptionPlan.types";
import type { CSSProperties, Dispatch, SetStateAction } from "react";

type Props = {
  workspaceId: Workspace.Id;
  workspaceSlug: string;
} & (
  | {
      type: "free";
      planGroup: FreeSubscriptionPlanGroup;
      currentSubscription: Workspace.WithSubscription["subscription"];
      currentSubscribedPlan?: SubscriptionPlan;
      defaultVariant: FreePlanVariants;
    }
  | {
      type: "paid";
      planGroup: PaidSubscriptionPlanGroup;
      currentSubscription: Workspace.WithSubscription["subscription"];
      currentSubscribedPlan?: SubscriptionPlan;
      defaultVariant: PaidPlanVariants;
    }
);

function _getInitialSelectedVariant(
  options: Props,
): FreePlanVariants | PaidPlanVariants {
  const { type, planGroup, defaultVariant } = options;
  const currentSubscription = options.currentSubscription;
  if (currentSubscription === undefined) {
    return defaultVariant;
  }

  if (type === "free") {
    if (
      currentSubscription !== undefined &&
      SubscriptionModule.isNativeFreeSubscription(currentSubscription)
    ) {
      return "free";
    }

    const currentSubscribedPolarProductId = currentSubscription.polarProductId;
    return planGroup.freePlan.polarProductId === currentSubscribedPolarProductId
      ? "free"
      : planGroup.payWhatYouWantPlan
        ? "custom"
        : "free";
  }

  const currentSubscribedPolarProductId = currentSubscription.polarProductId;
  if (currentSubscribedPolarProductId === undefined) {
    return defaultVariant;
  }

  const isMonthlyPlan =
    planGroup.monthlyPlan.polarProductId === currentSubscribedPolarProductId;
  return isMonthlyPlan ? "month" : "year";
}

function _getSelectedPlan({
  props,
  selectedVariant,
}: {
  props: Props;
  selectedVariant: FreePlanVariants | PaidPlanVariants;
}): SubscriptionPlan {
  if (props.type === "free") {
    return selectedVariant === "custom"
      ? (props.planGroup.payWhatYouWantPlan ?? props.planGroup.freePlan)
      : props.planGroup.freePlan;
  }
  return selectedVariant === "month"
    ? props.planGroup.monthlyPlan
    : props.planGroup.annualPlan;
}

type PlanCardState = {
  selectedVariant: FreePlanVariants | PaidPlanVariants;
  setSelectedVariant: Dispatch<
    SetStateAction<FreePlanVariants | PaidPlanVariants>
  >;
  selectedPlan: SubscriptionPlan;
  isCurrentSubscribedPlan: boolean;
  paidPlanDiscount: number | undefined;
  isRecommended: boolean;
  onSelectPlan: () => Promise<void>;
  isLoading: boolean;
};

function usePlanCardState(props: Props): PlanCardState {
  const [selectedVariant, setSelectedVariant] = useState<
    FreePlanVariants | PaidPlanVariants
  >(_getInitialSelectedVariant(props));
  const selectedPlan = _getSelectedPlan({ props, selectedVariant });
  const isCurrentSubscribedPlan = _isCurrentSubscribedPlan({
    currentSubscription: props.currentSubscription,
    currentSubscribedPlan: props.currentSubscribedPlan,
    selectedPlan,
  });
  const paidPlanDiscount =
    props.type === "paid"
      ? calculateYearlyDiscount({
          monthlyPlanPrice:
            props.planGroup.monthlyPlan.normalizedPricePerSeatPerMonth,
          annualPlanPricePerMonth:
            props.planGroup.annualPlan.normalizedPricePerSeatPerMonth,
        })
      : undefined;
  const { onSelectPlan, isLoading } = useSelectPlanAction({
    workspaceId: props.workspaceId,
    workspaceSlug: props.workspaceSlug,
    currentSubscription: props.currentSubscription,
    currentSubscribedPlan: props.currentSubscribedPlan,
    selectedPlan,
  });
  return {
    selectedVariant,
    setSelectedVariant,
    selectedPlan,
    isCurrentSubscribedPlan,
    paidPlanDiscount,
    isRecommended: props.planGroup.featurePlan.metadata.isRecommendedPlan,
    onSelectPlan,
    isLoading,
  };
}

function _getPlanCardStyle(isRecommended: boolean): CSSProperties {
  return {
    flex: 1,
    ...(isRecommended && {
      borderWidth: 2,
      borderColor: "var(--mantine-color-violet-5)",
    }),
  };
}

function _isCurrentSubscribedPlan(options: {
  currentSubscription: Props["currentSubscription"];
  currentSubscribedPlan: SubscriptionPlan | undefined;
  selectedPlan: SubscriptionPlan;
}): boolean {
  const { currentSubscription, currentSubscribedPlan, selectedPlan } = options;
  if (!currentSubscription || !currentSubscribedPlan) {
    return false;
  }
  // Polar-backed subscription: the plan card is current when its Polar
  // product id matches. Native free subscription: any free plan card is
  // current (free is identity-less).
  return (
    selectedPlan.polarProductId === currentSubscription.polarProductId ||
    (SubscriptionModule.isNativeFreeSubscription(currentSubscription) &&
      selectedPlan.priceType === "free")
  );
}

/** Displays a subscription plan tier, pricing toggle, features, and CTA. */
export function PlanCard(props: Props): JSX.Element {
  const { t } = useLingui();
  const state = usePlanCardState(props);
  const { featurePlan } = state.selectedPlan;

  return (
    <Card
      withBorder
      padding="lg"
      radius="md"
      style={_getPlanCardStyle(state.isRecommended)}
    >
      <Stack gap="md" h="100%">
        <PlanCardHeader
          planName={featurePlan.metadata.featurePlanName}
          description={state.selectedPlan.description}
          isRecommended={state.isRecommended}
          isCurrentSubscribedPlan={state.isCurrentSubscribedPlan}
        />
        <PlanCardPricingSection
          type={props.type}
          planGroup={props.planGroup}
          selectedVariant={state.selectedVariant}
          selectedPlan={state.selectedPlan}
          paidPlanDiscount={state.paidPlanDiscount}
          onSelectVariant={state.setSelectedVariant}
        />
        <PlanFeatures features={featurePlan.metadata.features} />
        <Button
          variant={state.isCurrentSubscribedPlan ? "outline" : "filled"}
          fullWidth
          mt="auto"
          disabled={state.isCurrentSubscribedPlan}
          onClick={state.onSelectPlan}
          loading={state.isLoading}
        >
          {state.isCurrentSubscribedPlan ? t`Current Plan` : t`Select Plan`}
        </Button>
      </Stack>
    </Card>
  );
}
