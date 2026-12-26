import { formatNumber } from "@avandar/utils";
import { Trans } from "@lingui/react/macro";
import { Text } from "@mantine/core";
import { match } from "ts-pattern";
import type { SubscriptionPlan } from "@/views/WorkspaceSettingsPage/WorkspaceBillingView/SubscriptionPlan.types";
import type { ReactNode } from "react";

type Props = {
  plan: SubscriptionPlan;
};

/** Price summary line shown inside ChangePlanModalContents. */
export function ChangePlanPriceInfo({ plan }: Props): ReactNode {
  return match(plan)
    .with({ priceType: "free" }, () => {
      return (
        <Text size="lg" fw={600} c="dimmed">
          <Trans>Free</Trans>
        </Text>
      );
    })
    .with({ priceType: "custom" }, (customPlan) => {
      return (
        <Text size="lg" fw={600}>
          <Trans>Pay What You Want</Trans>
          <Text component="span" size="sm" fw={400} c="dimmed" ml="xs">
            {customPlan.planInterval === "month" ? (
              <Trans>(Monthly billing)</Trans>
            ) : (
              <Trans>(Annual billing)</Trans>
            )}
          </Text>
        </Text>
      );
    })
    .with({ priceType: "seat_based" }, (seatPlan) => {
      const formattedPrice = formatNumber(
        seatPlan.normalizedPricePerSeatPerMonth,
        { style: "currency", currency: seatPlan.priceCurrency.toUpperCase() },
      );
      return (
        <Text size="lg" fw={600}>
          <Trans>{formattedPrice}/seat</Trans>
          <Text component="span" size="sm" fw={400} c="dimmed" ml="xs">
            {seatPlan.planInterval === "year" ? (
              <Trans>/month (paid yearly)</Trans>
            ) : (
              <Trans>/month</Trans>
            )}
          </Text>
        </Text>
      );
    })
    .exhaustive();
}
