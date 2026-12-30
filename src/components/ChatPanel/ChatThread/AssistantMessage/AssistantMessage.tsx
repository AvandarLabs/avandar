import {
  ActionBarPrimitive,
  MessagePrimitive,
  useMessage,
  useThread,
} from "@assistant-ui/react";
import { propEq } from "@avandar/utils";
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
import { QuestionCardReplyMessage } from "@/components/ChatPanel/QuestionCardReplyMessage/QuestionCardReplyMessage";
import { extractText } from "@/components/ChatPanel/useAvandarChatRuntime/chatRuntimeTurnHelpers";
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

/** Whether a message draws nothing: it has no parts, or only blank text. */
function _isBlank(
  message: Readonly<{ content: ReadonlyArray<{ type: string }> }>,
): boolean {
  return (
    message.content.every(propEq("type", "text")) &&
    extractText(message.content).trim() === ""
  );
}

/** Whether a blank message has settled cleanly without running or failing. */
function _isBlankSettled(
  message: Readonly<{
    content: ReadonlyArray<{ type: string }>;
    status?: Readonly<{ type: string }>;
  }>,
): boolean {
  return (
    _isBlank(message) &&
    message.status?.type !== "running" &&
    message.status?.type !== "incomplete"
  );
}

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
 * Whether a blank settled reply owns the active clarification card (or sits at
 * the end of the thread above a card stored without an owner id), so it is
 * hidden instead of rendering a failure notice.
 */
function useIsEmptyAbovePendingClarification(): boolean {
  const { pendingClarification } = ChatPanelStateManager.useState();
  const messageId = useMessage((message) => {
    return message.id;
  });
  const isEmptySettled = useMessage(_isBlankSettled);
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
  if (!isEmptySettled || pendingClarification === undefined) {
    return false;
  }
  return pendingClarification.assistantMessageId !== undefined
    ? pendingClarification.assistantMessageId === messageId
    : isLastNonViewChange;
}

/**
 * Renders a single assistant turn in the thread. `EmptyReply` stands in
 * while it has no content, and `MessagePrimitive.Parts` draws the content
 * after that. A reply covered by the user's answer record, a blank trailing
 * reply waiting above a live clarification card, or a blank settled reply
 * that only opened a question card is left out. Selected by
 * `ThreadPrimitive.Messages` for messages with the `assistant` role.
 */
export function AssistantMessage(): React.ReactNode {
  const { t } = useLingui();
  const isHidden = useMessage(isHiddenChatThreadMessage);
  const isEmpty = useMessage(_isBlank);
  const isRunning = useMessage((message) => {
    return message.status?.type === "running";
  });
  const isCovered = useIsCoveredByAnswer();
  const isAbovePendingClarification = useIsEmptyAbovePendingClarification();
  const isBlankAskedOnCard = useMessage((message) => {
    return (
      _isBlankSettled(message) &&
      QuestionCardReplyMessage.isAskedOnCard(message.metadata)
    );
  });
  return isHidden ||
    isCovered ||
    isAbovePendingClarification ||
    isBlankAskedOnCard ? null : (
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
