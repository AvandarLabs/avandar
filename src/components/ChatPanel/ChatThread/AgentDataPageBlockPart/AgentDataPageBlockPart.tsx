import { useLingui } from "@lingui/react/macro";
import { Stack, Text } from "@mantine/core";
import { IconLayoutDashboard } from "@tabler/icons-react";
import { clsx } from "clsx";
import { useId } from "react";
import {
  AgentDataPageCardStore,
  useAgentDataPageCardStatus,
} from "@/components/ChatPanel/AgentDataPageCardStore/AgentDataPageCardStore";
import { useChatSessions } from "@/components/ChatPanel/ChatSessionProvider/useChatSessions";
import { AgentDataPageBlock } from "@/components/ChatPanel/ChatThread/AgentDataPageBlockPart/AgentDataPageBlock";
import classes from "@/components/ChatPanel/ChatThread/AgentDataPageBlockPart/AgentDataPageBlockPart.module.css";
import { AgentDataPageBlockPreview } from "@/components/ChatPanel/ChatThread/AgentDataPageBlockPart/AgentDataPageBlockPreview";
import { AgentDataPagePendingActions } from "@/components/ChatPanel/ChatThread/AgentDataPageBlockPart/AgentDataPagePendingActions";
import { AgentDataPageStatusActions } from "@/components/ChatPanel/ChatThread/AgentDataPageBlockPart/AgentDataPageStatusActions";
import { AgentDataPageStatusRegion } from "@/components/ChatPanel/ChatThread/AgentDataPageBlockPart/AgentDataPageStatusRegion";
import { AgentDataPageUnavailableNote } from "@/components/ChatPanel/ChatThread/AgentDataPageBlockPart/AgentDataPageUnavailableNote";
import cardClasses from "@/components/RichText/Gadget/GadgetCard/GadgetCard.module.css";
import { useCurrentUser } from "@/hooks/users/useCurrentUser";
import { useCurrentWorkspace } from "@/hooks/workspaces/useCurrentWorkspace";
import type { AgentDataPageCardIdentity } from "@/components/ChatPanel/AgentDataPageCardStore/AgentDataPageCardStore";
import type { DataMessagePartProps } from "@assistant-ui/react";
import type { ReactNode } from "react";

/** The identity that scopes this card's status, once it is known. */
function useCardIdentity(): AgentDataPageCardIdentity | undefined {
  const workspace = useCurrentWorkspace();
  const userId = useCurrentUser()?.id;
  const sessionId = useChatSessions()?.index.selectedId;
  if (userId === undefined || !sessionId) {
    return undefined;
  }
  return { workspaceId: workspace.id, userId, sessionId };
}

/**
 * The agent's proposal to add one block to a data page, inside an
 * assistant message: a preview of the block, the data page it goes to (or
 * a picker), and Confirm and Cancel. Confirming saves the block with no
 * model call. What the user did is kept in `AgentDataPageCardStore`, so
 * the card shows its outcome after a reload and the agent hears of it on
 * the next turn.
 */
export function AgentDataPageBlockPart(
  props: DataMessagePartProps,
): ReactNode {
  const { t } = useLingui();
  const titleId = useId();
  const identity = useCardIdentity();
  const card = AgentDataPageBlock.parse(props.data);
  const status = useAgentDataPageCardStatus(identity, card?.cardId ?? "");
  if (!card) {
    return null;
  }
  const onRetry = (): void => {
    if (identity) {
      AgentDataPageCardStore.clearStatus(identity, card.cardId);
    }
  };
  return (
    <div
      role="group"
      aria-labelledby={titleId}
      className={clsx(cardClasses.card, classes.root)}
    >
      <div className={cardClasses.header}>
        <span className={cardClasses.iconTile}>
          <IconLayoutDashboard aria-hidden size={16} />
        </span>
        <Text id={titleId} fw={600} size="sm">
          {t`Add to dashboard`}
        </Text>
      </div>
      <Stack gap="sm" className={classes.body}>
        <AgentDataPageBlockPreview card={card} />
        <AgentDataPageStatusRegion status={status} />
        {status ? (
          <AgentDataPageStatusActions status={status} onRetry={onRetry} />
        ) : null}
        {!status && identity && (
          <AgentDataPagePendingActions card={card} identity={identity} />
        )}
        {!status && !identity && <AgentDataPageUnavailableNote />}
      </Stack>
    </div>
  );
}
