import { useLingui } from "@lingui/react/macro";
import { Stack, Text } from "@mantine/core";
import { IconLayoutDashboard } from "@tabler/icons-react";
import { clsx } from "clsx";
import { useId } from "react";
import {
  AgentDashboardCardStore,
  useAgentDashboardCardStatus,
} from "@/components/ChatPanel/AgentDashboardCardStore/AgentDashboardCardStore";
import { useChatSessions } from "@/components/ChatPanel/ChatSessionProvider/useChatSessions";
import { AgentDashboardBlock } from "@/components/ChatPanel/ChatThread/AgentDashboardBlockPart/AgentDashboardBlock";
import classes from "@/components/ChatPanel/ChatThread/AgentDashboardBlockPart/AgentDashboardBlockPart.module.css";
import { AgentDashboardBlockPreview } from "@/components/ChatPanel/ChatThread/AgentDashboardBlockPart/AgentDashboardBlockPreview";
import { AgentDashboardPendingActions } from "@/components/ChatPanel/ChatThread/AgentDashboardBlockPart/AgentDashboardPendingActions";
import { AgentDashboardStatusActions } from "@/components/ChatPanel/ChatThread/AgentDashboardBlockPart/AgentDashboardStatusActions";
import { AgentDashboardStatusRegion } from "@/components/ChatPanel/ChatThread/AgentDashboardBlockPart/AgentDashboardStatusRegion";
import { AgentDashboardUnavailableNote } from "@/components/ChatPanel/ChatThread/AgentDashboardBlockPart/AgentDashboardUnavailableNote";
import cardClasses from "@/components/RichText/Gadget/GadgetCard/GadgetCard.module.css";
import { useCurrentUser } from "@/hooks/users/useCurrentUser";
import { useCurrentWorkspace } from "@/hooks/workspaces/useCurrentWorkspace";
import type { AgentDashboardCardIdentity } from "@/components/ChatPanel/AgentDashboardCardStore/AgentDashboardCardStore";
import type { DataMessagePartProps } from "@assistant-ui/react";
import type { ReactNode } from "react";

/** The identity that scopes this card's status, once it is known. */
function useCardIdentity(): AgentDashboardCardIdentity | undefined {
  const workspace = useCurrentWorkspace();
  const userId = useCurrentUser()?.id;
  const sessionId = useChatSessions()?.index.selectedId;
  if (userId === undefined || !sessionId) {
    return undefined;
  }
  return { workspaceId: workspace.id, userId, sessionId };
}

function _renderCardFooter(options: {
  card: ReturnType<typeof AgentDashboardBlock.parse>;
  identity: AgentDashboardCardIdentity | undefined;
  status: ReturnType<typeof useAgentDashboardCardStatus>;
}): ReactNode {
  const { card, identity, status } = options;
  if (!card) {
    return null;
  }
  if (status) {
    return (
      <AgentDashboardStatusActions
        status={status}
        onRetry={() => {
          if (identity) {
            AgentDashboardCardStore.clearStatus(identity, card.cardId);
          }
        }}
      />
    );
  }
  if (identity) {
    return <AgentDashboardPendingActions card={card} identity={identity} />;
  }
  return <AgentDashboardUnavailableNote />;
}

/**
 * The agent's proposal to rename or add one block to a dashboard, inside an
 * assistant message.
 */
export function AgentDashboardBlockPart(
  props: DataMessagePartProps,
): ReactNode {
  const { t } = useLingui();
  const titleId = useId();
  const identity = useCardIdentity();
  const card = AgentDashboardBlock.parse(props.data);
  const status = useAgentDashboardCardStatus(identity, card?.cardId ?? "");
  if (!card) {
    return null;
  }
  const title =
    card.proposal.kind === "rename"
      ? t`Rename dashboard`
      : t`Add to dashboard`;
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
          {title}
        </Text>
      </div>
      <Stack gap="sm" className={classes.body}>
        <AgentDashboardBlockPreview card={card} />
        <AgentDashboardStatusRegion status={status} />
        {_renderCardFooter({ card, identity, status })}
      </Stack>
    </div>
  );
}
