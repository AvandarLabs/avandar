import { matchLiteral } from "@avandar/utils";
import { Plural, Trans } from "@lingui/react/macro";
import { Text } from "@mantine/core";
import type { Subscription } from "$/models/Subscription/Subscription";
import type { ReactNode } from "react";

type Props = {
  subscription: Subscription.T;
};

/** Explains the shareable-dashboard limit for a workspace with a plan row. */
export function SubscribedLimitMessage({
  subscription,
}: Readonly<Props>): ReactNode {
  const maxAllowed = subscription.maxShareableDashboardsAllowed ?? 0;
  return matchLiteral(subscription.featurePlanType, {
    free: () => {
      return (
        <Text>
          <Trans>
            Your current plan only lets you share or publish{" "}
            <Plural value={maxAllowed} one="# dashboard" other="# dashboards" />
            . Upgrade to our Starter or Impact plan to share as many dashboards
            as you like.
          </Trans>
        </Text>
      );
    },
    basic: () => {
      return (
        <Text>
          <Trans>
            Your current plan only lets you share or publish{" "}
            <Plural value={maxAllowed} one="# dashboard" other="# dashboards" />
            . Upgrade to our Impact plan to share as many dashboards as you
            like.
          </Trans>
        </Text>
      );
    },
    premium: () => {
      return (
        <Text>
          <Trans>
            Your current plan only lets you share or publish{" "}
            <Plural value={maxAllowed} one="# dashboard" other="# dashboards" />
            . Contact us to raise the limit for your workspace.
          </Trans>
        </Text>
      );
    },
  });
}
