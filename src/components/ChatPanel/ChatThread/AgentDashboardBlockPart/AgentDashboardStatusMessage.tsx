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
      return <Text size="sm">{t`Nothing was added.`}</Text>;
    case "confirmed":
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
