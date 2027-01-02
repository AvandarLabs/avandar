import { Trans } from "@lingui/react/macro";
import { Text } from "@mantine/core";
import { match } from "ts-pattern";
import { PaidPlanPriceRow } from "@/views/WorkspaceSettingsPage/WorkspaceBillingView/PlanCard/PaidPlanPriceRow";
import { PlanSwitch } from "@/views/WorkspaceSettingsPage/WorkspaceBillingView/PlanCard/PlanVariantSwitch/PlanVariantSwitch";
import {
  isValidFreePlanVariant,
  isValidPaidPlanVariant,
} from "@/views/WorkspaceSettingsPage/WorkspaceBillingView/planUtils";
import type {
  FreePlanVariants,
  FreeSubscriptionPlanGroup,
  PaidPlanVariants,
  PaidSubscriptionPlanGroup,
  SubscriptionPlan,
} from "@/views/WorkspaceSettingsPage/WorkspaceBillingView/SubscriptionPlan.types";
import type { ReactNode } from "react";

type Props = {
  type: "free" | "paid";
  planGroup: FreeSubscriptionPlanGroup | PaidSubscriptionPlanGroup;
  selectedVariant: FreePlanVariants | PaidPlanVariants;
  selectedPlan: SubscriptionPlan;
  paidPlanDiscount: number | undefined;
  onSelectVariant: (variant: FreePlanVariants | PaidPlanVariants) => void;
};

/** Variant switcher and price readout for a billing PlanCard. */
export function PlanCardPricingSection(props: Props): ReactNode {
  const { planGroup, selectedVariant, selectedPlan } = props;
  const shouldShowSwitch =
    planGroup.type !== "free" || planGroup.payWhatYouWantPlan !== undefined;

  const planSwitch = shouldShowSwitch
    ? match(props.type)
        .with("free", () => {
          return isValidFreePlanVariant(selectedVariant) ? (
            <PlanSwitch
              type="free"
              value={selectedVariant}
              onChange={props.onSelectVariant}
            />
          ) : null;
        })
        .with("paid", () => {
          return isValidPaidPlanVariant(selectedVariant) ? (
            <PlanSwitch
              type="paid"
              value={selectedVariant}
              onChange={props.onSelectVariant}
              withHighlight={selectedPlan.featurePlan.type === "premium"}
            />
          ) : null;
        })
        .exhaustive()
    : null;

  return (
    <>
      {planSwitch}
      {selectedPlan.priceType === "free" ? (
        <Text size="xl" fw={600}>
          <Trans>Free</Trans>
        </Text>
      ) : selectedPlan.priceType === "seat_based" ? (
        <PaidPlanPriceRow
          discount={props.paidPlanDiscount}
          plan={selectedPlan}
        />
      ) : null}
    </>
  );
}
