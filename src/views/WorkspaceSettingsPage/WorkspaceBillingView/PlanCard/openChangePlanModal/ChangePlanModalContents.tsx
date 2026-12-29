import { Paper } from "@avandar/ui";
import { Trans } from "@lingui/react/macro";
import { Divider, Stack, Text } from "@mantine/core";
import { ChangePlanPriceInfo } from "@/views/WorkspaceSettingsPage/WorkspaceBillingView/PlanCard/openChangePlanModal/ChangePlanPriceInfo";
import { PlanFeatures } from "@/views/WorkspaceSettingsPage/WorkspaceBillingView/PlanFeatures";
import type { SubscriptionPlan } from "@/views/WorkspaceSettingsPage/WorkspaceBillingView/SubscriptionPlan.types";

type Props = {
  newPlan: SubscriptionPlan;
};

/** Renders change plan modal contents. */
export function ChangePlanModalContents({ newPlan }: Props): JSX.Element {
  return (
    <Stack>
      <Paper noShadow bg="white">
        <Text size="sm" c="dimmed" mb="xs">
          <Trans>You are about to change your subscription plan to:</Trans>
        </Text>
        <Text size="xl" fw={700} mb="xs">
          {newPlan.featurePlan.metadata.featurePlanName}
        </Text>
        {newPlan.description ? (
          <Text size="sm" c="dimmed" mb="md">
            {newPlan.description}
          </Text>
        ) : null}
        <ChangePlanPriceInfo plan={newPlan} />
        <Divider my="md" />
        <Text size="sm" fw={600} mb="sm">
          <Trans>Plan Features:</Trans>
        </Text>
        <PlanFeatures features={newPlan.featurePlan.metadata.features} />
      </Paper>
      <Paper shadow="xs" withBorder={false} bg="yellow.0">
        <Text c="yellow.9">
          {newPlan.priceType === "custom" ? (
            <strong>
              <Trans>
                Upgrading to a &quot;Pay What You Want&quot; plan can only be
                done through the billing portal.
                <br />
                The button below will take you there.
              </Trans>
            </strong>
          ) : (
            <Trans>
              Please confirm that you would like to proceed with this plan
              change. Your subscription will be updated accordingly.
            </Trans>
          )}
        </Text>
      </Paper>
    </Stack>
  );
}
