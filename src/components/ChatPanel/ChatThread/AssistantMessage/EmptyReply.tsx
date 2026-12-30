import { Trans } from "@lingui/react/macro";
import { Text } from "@mantine/core";
import { AssistantProgress } from "@/components/ChatPanel/ChatThread/AssistantMessage/AssistantProgress/AssistantProgress";
import type { ReactNode } from "react";

type Props = {
  isRunning: boolean;
};

/**
 * What a reply with no content says: what Avandar is doing while the turn
 * runs, and that the reply failed once it ended. `AssistantMessage` mounts
 * this while the reply has no content.
 */
export function EmptyReply({ isRunning }: Readonly<Props>): ReactNode {
  return (
    <div role="status">
      {isRunning ? (
        <AssistantProgress />
      ) : (
        <Text size="sm" c="neutral.7">
          <Trans>
            Avandar could not answer this time. Try again in a moment.
          </Trans>
        </Text>
      )}
    </div>
  );
}
