import { Trans } from "@lingui/react/macro";
import { Text, Title } from "@mantine/core";
import type { ReactNode } from "react";

type Props = {
  hideTitle?: boolean;
  hideIntroText?: boolean;
  currentFeaturePlanName?: string;
};

/** Heading, intro text, and current-plan indicator for WorkspaceBillingView. */
export function BillingViewHeader({
  hideTitle,
  hideIntroText,
  currentFeaturePlanName,
}: Props): ReactNode {
  if (hideIntroText) {
    return null;
  }
  return (
    <div>
      {!hideTitle ? (
        <Title order={3} mb="xs">
          <Trans>Billing</Trans>
        </Title>
      ) : null}
      <Text c="dimmed">
        <Trans>Choose a plan that works best for your workspace.</Trans>
      </Text>
      {currentFeaturePlanName ? (
        <Text size="md" mt="xs" fw={500}>
          <Trans>
            You are currently on the{" "}
            <Text span fw={700}>
              {currentFeaturePlanName}
            </Text>{" "}
            plan.
          </Trans>
        </Text>
      ) : null}
    </div>
  );
}
