import { useLingui } from "@lingui/react/macro";
import { Text } from "@mantine/core";
import type { AgentDashboardCardStatus } from "@/components/ChatPanel/AgentDashboardCardStore/AgentDashboardCardStore";
import type { ReactNode } from "react";

type FailedReason = Extract<
  AgentDashboardCardStatus,
  { status: "failed" }
>["reason"];

/** Why a card could not save. */
export function AgentDashboardFailedMessage({
  reason,
}: {
  reason: FailedReason;
}): ReactNode {
  const { t } = useLingui();
  switch (reason) {
    case "network":
      return (
        <Text size="sm">{t`Couldn't save. Check your connection and try again.`}</Text>
      );
    case "stale":
      return (
        <Text size="sm">{t`The dashboard changed while saving. Try again.`}</Text>
      );
    case "unavailable":
      return <Text size="sm">{t`This dashboard is no longer available.`}</Text>;
    case "map_unavailable":
      return <Text size="sm">{t`This map is no longer available.`}</Text>;
  }
}
