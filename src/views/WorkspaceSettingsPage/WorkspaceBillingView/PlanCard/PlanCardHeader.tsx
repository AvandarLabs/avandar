import { Trans, useLingui } from "@lingui/react/macro";
import { Badge, Group, Text, Tooltip } from "@mantine/core";
import css from "@/views/WorkspaceSettingsPage/WorkspaceBillingView/PlanCard/PlanCard.module.css";
import type { ReactNode } from "react";

type Props = {
  planName: string;
  description: string;
  isRecommended: boolean;
  isCurrentSubscribedPlan: boolean;
};

/** Plan title, description, and Recommended / Current Plan badges. */
export function PlanCardHeader({
  planName,
  description,
  isRecommended,
  isCurrentSubscribedPlan,
}: Props): ReactNode {
  const { t } = useLingui();
  return (
    <Group justify="space-between" align="flex-start">
      <div>
        <Group gap="sm" mb="xs">
          <Text fw={600} size="lg">
            {planName}
          </Text>
          {isRecommended ? (
            <Badge color="violet" variant="light" size="lg">
              <Trans>Recommended</Trans>
            </Badge>
          ) : null}
          {isCurrentSubscribedPlan ? (
            <Tooltip
              color="neutral.8"
              label={t`You are currently subscribed to this plan.`}
              className={css.currentPlanBadgeTooltip}
            >
              <Badge
                className={css.currentPlanBadge}
                variant="gradient"
                gradient={{ from: "primary.4", to: "primary.6" }}
              >
                <Trans>Current Plan</Trans>
              </Badge>
            </Tooltip>
          ) : null}
        </Group>
        <Text size="sm" c="dimmed">
          {description}
        </Text>
      </div>
    </Group>
  );
}
