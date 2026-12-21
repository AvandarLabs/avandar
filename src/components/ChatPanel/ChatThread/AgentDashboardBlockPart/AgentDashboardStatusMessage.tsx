import { useLingui } from "@lingui/react/macro";
import { Text } from "@mantine/core";
import { AgentDashboardFailedMessage } from "@/components/ChatPanel/ChatThread/AgentDashboardBlockPart/AgentDashboardFailedMessage";
import type { AgentDashboardCardStatus } from "@/components/ChatPanel/AgentDashboardCardStore/AgentDashboardCardStore";
import type { ReactNode } from "react";

/** The message a card shows once the user has acted on it. */
export function AgentDashboardStatusMessage({
  status,
}: {
  status: AgentDashboardCardStatus;
}): ReactNode {
  const { t } = useLingui();
  switch (status.status) {
    case "cancelled":
      return (
        <Text size="sm">
          {status.operation === "rename"
            ? t`The dashboard was not renamed.`
            : t`Nothing was added.`}
        </Text>
      );
    case "confirmed":
      if (status.operation === "rename") {
        return (
          <Text size="sm">
            {status.isUnsaved
              ? t`Renamed in the open editor. Save the dashboard to keep it.`
              : t`Dashboard renamed.`}
          </Text>
        );
      }
      if (status.fallback) {
        return (
          <Text size="sm">
            {status.isUnsaved
              ? t`Could not find that position, so it was added at the bottom of the open editor. Save the dashboard to keep it.`
              : t`Could not find that position, so it was added at the bottom of the dashboard.`}
          </Text>
        );
      }
      return (
        <Text size="sm">
          {status.isUnsaved
            ? t`It is in the open editor. Save the dashboard to keep it.`
            : t`Added to the dashboard.`}
        </Text>
      );
    case "failed":
      return <AgentDashboardFailedMessage reason={status.reason} />;
  }
}
