import { useLingui } from "@lingui/react/macro";
import { Text } from "@mantine/core";
import { AgentDataPageFailedMessage } from "@/components/ChatPanel/ChatThread/AgentDataPageBlockPart/AgentDataPageFailedMessage";
import type { AgentDataPageCardStatus } from "@/components/ChatPanel/AgentDataPageCardStore/AgentDataPageCardStore";
import type { ReactNode } from "react";

/** The message a card shows once the user has acted on it. */
export function AgentDataPageStatusMessage({
  status,
}: {
  status: AgentDataPageCardStatus;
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
      return <AgentDataPageFailedMessage reason={status.reason} />;
  }
}
