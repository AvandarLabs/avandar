import { useLingui } from "@lingui/react/macro";
import { Button, Group } from "@mantine/core";
import { AgentDataPageOpenLink } from "@/components/ChatPanel/ChatThread/AgentDataPageBlockPart/AgentDataPageOpenLink";
import type { AgentDataPageCardStatus } from "@/components/ChatPanel/AgentDataPageCardStore/AgentDataPageCardStore";
import type { ReactNode } from "react";

/** What the user can do next: open the data page, or retry a failed save. */
export function AgentDataPageStatusActions({
  status,
  onRetry,
}: {
  status: AgentDataPageCardStatus;
  onRetry: () => void;
}): ReactNode {
  const { t } = useLingui();
  if (status.status === "confirmed") {
    return (
      <AgentDataPageOpenLink
        dataPageId={status.dataPageId}
        dataPageName={status.dataPageName}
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
