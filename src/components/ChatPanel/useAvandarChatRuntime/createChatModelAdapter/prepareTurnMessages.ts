import { Model } from "@avandar/models";
import { isNotNull, matchLiteral, propEq } from "@avandar/utils";
import { HostedAnswerText } from "$/agent/HostedAnswerText/HostedAnswerText";
import { ChatMentionToken } from "$/agent/mentions/ChatMentionToken";
import { ChatViewEvent } from "@/components/ChatPanel/ChatViewEvent/ChatViewEvent";
import { DiscoveryContinuationMessage } from "@/components/ChatPanel/DiscoveryContinuationMessage/DiscoveryContinuationMessage";
import { OfflineAnswerMessage } from "@/components/ChatPanel/OfflineAnswerMessage/OfflineAnswerMessage";
import {
  buildLocalGadgetName,
  loadTurnGadgetContext,
  toHostedChatMessages,
  toLocalModelMessages,
} from "@/components/ChatPanel/useAvandarChatRuntime/agentMentions/loadTurnGadgetContext";
import { extractText } from "@/components/ChatPanel/useAvandarChatRuntime/chatRuntimeTurnHelpers";
import { maskLegacyDashboardRenameText } from "@/components/ChatPanel/useAvandarChatRuntime/dashboardBlocks/dashboardEditMaskHelpers";
import { getLastQuestionFromMessages } from "@/components/ChatPanel/useAvandarChatRuntime/getLastQuestionFromMessages/getLastQuestionFromMessages";
import type { ChatClientMessage } from "$/models/chat/ChatClientMessage/ChatClientMessage";
import type { Gadget } from "$/models/gadgets/Gadget/Gadget";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { AgentTurnGadgetContext } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/dataAgentConversation.types";
import type { ChatModelAdapter } from "@assistant-ui/react";

/** The thread as Assistant UI hands it to the adapter. */
export type ThreadMessages = Parameters<ChatModelAdapter["run"]>[0]["messages"];

/** One turn's thread, in the form each path may read. */
export type TurnMessages = {
  /**
   * The thread with its ref tokens and offline answers hidden, and each
   * hosted reply as the model wrote it. Only the agent path reads it.
   */
  apiMessages: ChatClientMessage.T[];
  /**
   * The thread with each mention as `@"Name"` with its real name, for uses
   * on the device: offline turns, the agent path's consent check, and
   * applying a response. Never posted to a hosted model.
   */
  localMessages: readonly ChatClientMessage.T[];
  /**
   * The thread with ref tokens kept and offline answers readable. Only
   * offline agent turns read it; they name each token on the device.
   */
  localTokenMessages: readonly ChatClientMessage.T[];
  /**
   * The thread as today's hosted chat receives it, each mention named by
   * its type only (`@"a chart"`), and offline answers hidden. Its consent
   * check runs on this text, so a consent ack matches the message it is
   * posted with.
   */
  hostedChatMessages: readonly ChatClientMessage.T[];
  gadgetContext: AgentTurnGadgetContext | undefined;
  /**
   * Gadgets the last real question mentions, so a clarification answer
   * does not hide them. Undefined off the agent path.
   */
  mentionCount: number | undefined;
  /** The last question as labels show it, each mention as `@Name`. */
  questionLabel: string;
};

/** Normalizes internal view-change and discovery lines for model input. */
export function getUserModelContentFromThreadMessage(
  options: Readonly<{
    metadata: Readonly<{ custom?: Record<string, unknown> }> | undefined;
    content: string;
  }>,
): string {
  const { metadata, content } = options;
  if (DiscoveryContinuationMessage.isInternal(metadata)) {
    return DiscoveryContinuationMessage.toModelContent(content);
  }
  const isViewChange =
    ChatViewEvent.isInternal(metadata) ||
    ChatViewEvent.isViewChangeContent(content);
  return isViewChange ? ChatViewEvent.toModelContent(content) : content;
}

/** Returns the hosted-safe representation of an assistant message's text. */
export function getHostedAssistantContentFromThreadMessage(
  options: Readonly<{
    metadata: Readonly<{ custom?: Record<string, unknown> }> | undefined;
    text: string;
  }>,
): string {
  const { metadata, text } = options;
  return OfflineAnswerMessage.isOfflineAnswer(metadata)
    ? OfflineAnswerMessage.hostedContent
    : HostedAnswerText.getModelText({
        text: maskLegacyDashboardRenameText(text),
        metadata,
      });
}

function _isEmptyCanceledAssistant(message: ThreadMessages[number]): boolean {
  const status = message.status;
  return (
    message.role === "assistant" &&
    extractText(message.content).length === 0 &&
    (status?.type === "running" ||
      (status?.type === "incomplete" && status.reason === "cancelled"))
  );
}

/**
 * Removes status-proven empty canceled predecessor exchanges from the raw
 * branch a turn starts with, so no model reads them again. Latest questions
 * and partial replies remain available for retry, with stored and displayed
 * history intact. A question no model received yet also stays, because the
 * turn that overtook it is the first one that can answer it.
 */
export function excludeCanceledExchanges(
  options: Readonly<{
    messages: ThreadMessages;
    /** IDs of the user messages no model has received. */
    unsentQuestionIds: ReadonlySet<string>;
  }>,
): ThreadMessages {
  const { messages, unsentQuestionIds } = options;
  const latestUser = messages.findLastIndex(propEq("role", "user"));
  let precedingUser = -1;
  const excluded = new Set<number>();
  messages.forEach((message, index) => {
    if (message.role === "user") {
      precedingUser = index;
      return;
    }
    const question = messages[precedingUser];
    const isUnsent =
      question !== undefined && unsentQuestionIds.has(question.id);
    if (!isUnsent && _isEmptyCanceledAssistant(message)) {
      excluded.add(index);
      if (precedingUser >= 0 && precedingUser !== latestUser) {
        excluded.add(precedingUser);
      }
    }
  });
  return messages.filter((_message, index) => {
    return !excluded.has(index);
  });
}

function _toApiMessages(
  options: Readonly<{ messages: ThreadMessages; isForHostedModel: boolean }>,
): ChatClientMessage.T[] {
  return options.messages
    .map((threadMessage) => {
      const text = extractText(threadMessage.content);
      if (!text) {
        return null;
      }
      const content =
        options.isForHostedModel && threadMessage.role === "assistant"
          ? getHostedAssistantContentFromThreadMessage({
              metadata: threadMessage.metadata,
              text,
            })
          : text;
      return matchLiteral(threadMessage.role, {
        system: Model.make("ChatClientMessage", {
          role: "system" as const,
          content,
        }),
        assistant: Model.make("ChatClientMessage", {
          role: "assistant" as const,
          content,
        }),
        user: Model.make("ChatClientMessage", {
          role: "user" as const,
          content: getUserModelContentFromThreadMessage({
            metadata: threadMessage.metadata,
            content,
          }),
        }),
      });
    })
    .filter((message): message is ChatClientMessage.T => {
      return isNotNull(message);
    });
}

function _hasGadgetRefs(
  options: Readonly<{
    apiMessages: readonly ChatClientMessage.T[];
    attachedRefs: readonly Gadget.Ref[];
  }>,
): boolean {
  const { apiMessages, attachedRefs } = options;
  return (
    attachedRefs.length > 0 ||
    apiMessages.some((message) => {
      return (
        message.role === "user" &&
        ChatMentionToken.refsFromText(message.content).length > 0
      );
    })
  );
}

async function _loadGadgetContext(
  options: Readonly<{
    apiMessages: readonly ChatClientMessage.T[];
    attachedRefs: readonly Gadget.Ref[];
    workspaceId: Workspace.Id;
  }>,
): Promise<AgentTurnGadgetContext | undefined> {
  if (!_hasGadgetRefs(options)) {
    return undefined;
  }
  const { createAgentGadgetContextLoader } =
    await import("@/components/ChatPanel/useAvandarChatRuntime/agentMentions/createAgentGadgetContextLoader");
  return loadTurnGadgetContext({
    apiMessages: options.apiMessages,
    attachedRefs: options.attachedRefs,
    loader: createAgentGadgetContextLoader(options.workspaceId),
  });
}

/**
 * Builds the turn's thread and loads its attached and mentioned gadgets
 * once. Ref tokens reach only the agent path, which names them with the
 * conversation's vault. Offline turns and labels read real names; today's
 * hosted chat reads each mention's type only.
 */
export async function prepareTurnMessages(
  options: Readonly<{
    messages: ThreadMessages;
    attachedRefs: readonly Gadget.Ref[];
    workspaceId: Workspace.Id;
    isAgentTurn: boolean;
  }>,
): Promise<TurnMessages> {
  const { messages } = options;
  const apiMessages = _toApiMessages({
    messages,
    isForHostedModel: true,
  });
  const gadgetContext = await _loadGadgetContext({
    apiMessages,
    attachedRefs: options.attachedRefs,
    workspaceId: options.workspaceId,
  });
  // Offline answers and real values stay readable on the device.
  const localTokenMessages = _toApiMessages({
    messages,
    isForHostedModel: false,
  });
  return {
    apiMessages,
    localMessages: toLocalModelMessages(localTokenMessages, gadgetContext),
    localTokenMessages,
    hostedChatMessages: toHostedChatMessages(apiMessages),
    gadgetContext,
    mentionCount: options.isAgentTurn
      ? ChatMentionToken.refsFromText(getLastQuestionFromMessages(apiMessages))
          .length
      : undefined,
    questionLabel: getLastQuestionFromMessages(
      apiMessages,
      buildLocalGadgetName(gadgetContext),
    ),
  };
}
