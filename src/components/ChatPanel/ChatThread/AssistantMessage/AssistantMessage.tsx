import {
  ActionBarPrimitive,
  MessagePrimitive,
  useMessage,
  useThread,
} from "@assistant-ui/react";
import { useLingui } from "@lingui/react/macro";
import { IconRefresh } from "@tabler/icons-react";
import { ChatPanelStateManager } from "@/components/ChatPanel/ChatPanelStateManager/ChatPanelStateManager";
import { AgentDashboardBlock } from "@/components/ChatPanel/ChatThread/AgentDashboardBlockPart/AgentDashboardBlock";
import { AgentDashboardBlockPartLazy } from "@/components/ChatPanel/ChatThread/AgentDashboardBlockPart/AgentDashboardBlockPartLazy";
import { AgentQueryResult } from "@/components/ChatPanel/ChatThread/AgentQueryResultPart/AgentQueryResult";
import { AgentQueryResultPartLazy } from "@/components/ChatPanel/ChatThread/AgentQueryResultPart/AgentQueryResultPartLazy";
import { EmptyReply } from "@/components/ChatPanel/ChatThread/AssistantMessage/EmptyReply";
import { isHiddenChatThreadMessage } from "@/components/ChatPanel/ChatThread/isHiddenChatThreadMessage";
import { isReplyCoveredByAnswer } from "@/components/ChatPanel/ChatThread/isReplyCoveredByAnswer/isReplyCoveredByAnswer";
import { MarkdownTextPart } from "@/components/ChatPanel/ChatThread/MarkdownTextPart/MarkdownTextPart";
import { ChatViewEvent } from "@/components/ChatPanel/ChatViewEvent/ChatViewEvent";
import css from "./AssistantMessage.module.css";

/**
 * How `MessagePrimitive.Parts` draws each part of an assistant message:
 * text as Markdown, and the agent's query results and dashboard proposals
 * as cards, whose chart code loads on first use. Kept at module level so it
 * is not rebuilt on every render.
 */
const MESSAGE_PART_COMPONENTS = {
  Text: MarkdownTextPart,
  data: {
    by_name: {
      [AgentQueryResult.PART_NAME]: AgentQueryResultPartLazy,
      [AgentDashboardBlock.PART_NAME]: AgentDashboardBlockPartLazy,
    },
  },
};

/** Whether the message says nothing the user's next message does not show. */
function useIsCoveredByAnswer(): boolean {
  const index = useMessage((message) => {
    return message.index;
  });
  return useThread((thread) => {
    return isReplyCoveredByAnswer({ messages: thread.messages, index });
  });
}

/**
 * Whether a blank settled reply sits at the end of the thread above an active
 * clarification card, so it is hidden instead of rendering a failure notice.
 */
function useIsEmptyAbovePendingClarification(): boolean {
  const { pendingClarification } = ChatPanelStateManager.useState();
  const isEmptySettled = useMessage((message) => {
    return (
      message.content.length === 0 &&
      message.status?.type !== "running" &&
      message.status?.type !== "incomplete"
    );
  });
  const index = useMessage((message) => {
    return message.index;
  });
  const isLastNonViewChange = useThread((thread) => {
    return (
      thread.messages.findLastIndex((message) => {
        return !ChatViewEvent.isViewChange(message);
      }) === index
    );
  });
  return (
    isEmptySettled && pendingClarification !== undefined && isLastNonViewChange
  );
}

/**
 * Renders a single assistant turn in the thread. `EmptyReply` stands in
 * while it has no content, and `MessagePrimitive.Parts` draws the content
 * after that. A reply covered by the user's answer record, or a blank
 * trailing reply waiting above a live clarification card, is left out.
 * Selected by `ThreadPrimitive.Messages` for messages with the `assistant`
 * role.
 */
export function AssistantMessage(): React.ReactNode {
  const { t } = useLingui();
  const isHidden = useMessage(isHiddenChatThreadMessage);
  const isEmpty = useMessage((message) => {
    return message.content.length === 0;
  });
  const isRunning = useMessage((message) => {
    return message.status?.type === "running";
  });
  const isCovered = useIsCoveredByAnswer();
  const isAbovePendingClarification = useIsEmptyAbovePendingClarification();
  return isHidden || isCovered || isAbovePendingClarification ? null : (
    <MessagePrimitive.Root className={css.assistantMessageRow}>
      <div className={css.assistantMessageStack}>
        <div className={css.assistantMessageBubble}>
          {isEmpty ? (
            <EmptyReply isRunning={isRunning} />
          ) : (
            <MessagePrimitive.Parts components={MESSAGE_PART_COMPONENTS} />
          )}
        </div>
        {isEmpty && isRunning ? null : (
          <ActionBarPrimitive.Root className={css.assistantMessageActions}>
            <ActionBarPrimitive.Reload
              className={css.assistantMessageTryAgainButton}
              aria-label={t`Try again`}
              title={t`Try again`}
            >
              <IconRefresh size={12} />
              <span>{t`Try again`}</span>
            </ActionBarPrimitive.Reload>
          </ActionBarPrimitive.Root>
        )}
      </div>
    </MessagePrimitive.Root>
  );
}
