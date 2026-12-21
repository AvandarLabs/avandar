import { t } from "@lingui/core/macro";
import { Text } from "@mantine/core";
import { AgentDashboardFailedMessage } from "@/components/ChatPanel/ChatThread/AgentDashboardBlockPart/AgentDashboardFailedMessage";
import type { AgentDashboardCardStatus } from "@/components/ChatPanel/AgentDashboardCardStore/AgentDashboardCardStore";
import type { ReactNode } from "react";

type ConfirmedStatus = Extract<
  AgentDashboardCardStatus,
  { status: "confirmed" }
>;

function _confirmedCopy(status: ConfirmedStatus): string {
  if (status.operation === "rename") {
    if (status.unchanged) {
      return status.isUnsaved
        ? t`Already has that title in the open editor. Save the dashboard to keep it.`
        : t`Dashboard already has that title.`;
    }
    return status.isUnsaved
      ? t`Renamed in the open editor. Save the dashboard to keep it.`
      : t`Dashboard renamed.`;
  }
  if (status.unchanged) {
    return status.isUnsaved
      ? t`Already in the open editor. Save the dashboard to keep it.`
      : t`Already on the dashboard.`;
  }
  if (status.fallback) {
    return status.isUnsaved
      ? t`Could not find that position, so it was added at the bottom of the open editor. Save the dashboard to keep it.`
      : t`Could not find that position, so it was added at the bottom of the dashboard.`;
  }
  return status.isUnsaved
    ? t`It is in the open editor. Save the dashboard to keep it.`
    : t`Added to the dashboard.`;
}

/** The message a card shows once the user has acted on it. */
export function AgentDashboardStatusMessage({
  status,
}: {
  status: AgentDashboardCardStatus;
}): ReactNode {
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
      return <Text size="sm">{_confirmedCopy(status)}</Text>;
    case "failed":
      return <AgentDashboardFailedMessage reason={status.reason} />;
  }
}
