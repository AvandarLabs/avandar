import { useLingui } from "@lingui/react/macro";
import { Button, Group } from "@mantine/core";
import { AgentDashboardOpenLink } from "@/components/ChatPanel/ChatThread/AgentDashboardBlockPart/AgentDashboardOpenLink";
import type { AgentDashboardCardStatus } from "@/components/ChatPanel/AgentDashboardCardStore/AgentDashboardCardStore";
import type { ReactNode } from "react";

/** What the user can do next: open the dashboard, or retry a failed save. */
export function AgentDashboardStatusActions({
  status,
  onRetry,
}: {
  status: AgentDashboardCardStatus;
  onRetry: () => void;
}): ReactNode {
  const { t } = useLingui();
  if (status.status === "confirmed") {
    return (
      <AgentDashboardOpenLink
        dashboardId={status.dashboardId}
        dashboardName={status.dashboardName}
      />
    );
  }
  if (
    status.status === "failed" &&
    status.reason !== "unavailable" &&
    status.reason !== "map_unavailable"
  ) {
    return (
      <Group>
        <Button variant="default" size="xs" onClick={onRetry}>
          {t`Retry`}
        </Button>
      </Group>
    );
  }
  return null;
}
