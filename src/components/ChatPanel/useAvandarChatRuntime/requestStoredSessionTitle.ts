import { prop, propEq } from "@avandar/utils";
import { buildChatSessionTitleExcerpt } from "$/agent/chatTitle/buildChatSessionTitleExcerpt";
import { HostedUserMessage } from "$/agent/HostedUserMessage/HostedUserMessage";
import { getGadgetTypeName } from "$/agent/mentions/AgentGadgetContext";
import { ChatMentionToken } from "$/agent/mentions/ChatMentionToken";
import { APIClient } from "@/clients/APIClient";
import { requestChatSessionTitle } from "@/components/ChatPanel/ChatSessionTitle/requestChatSessionTitle";
import { OfflineAnswerMessage } from "@/components/ChatPanel/OfflineAnswerMessage/OfflineAnswerMessage";
import { extractText } from "@/components/ChatPanel/useAvandarChatRuntime/chatRuntimeTurnHelpers";
import { filterHostedTurnMessages } from "@/components/ChatPanel/useAvandarChatRuntime/createChatModelAdapter/hostedTurnConsentHelpers";
import { OfflineChatEngineStore } from "@/stores/OfflineChatEngineStore/OfflineChatEngineStore";
import type { ChatSessionKind } from "@/components/ChatPanel/ChatSessionIndex/ChatSessionIndex";
import type { useChatSessions } from "@/components/ChatPanel/ChatSessionProvider/useChatSessions";
import type { ThreadMessageLike } from "@assistant-ui/react";

type RequestStoredSessionTitleOptions = {
  messages: readonly ThreadMessageLike[];
  mask: ((text: string) => string) | undefined;
  sessionId: string;
  workspaceId: string;
  sessions: ReturnType<typeof useChatSessions>;
  locale: string;
  placeholders: Readonly<Record<ChatSessionKind, string>>;
};

function _messageText(content: ThreadMessageLike["content"]): string {
  return typeof content === "string" ? content : extractText(content);
}

function _selectTitleMessages(
  options: Readonly<{
    messages: readonly ThreadMessageLike[];
    assistant: ThreadMessageLike;
    isOffline: boolean;
  }>,
): readonly ThreadMessageLike[] | undefined {
  const { messages, assistant, isOffline } = options;
  if (isOffline) {
    return messages;
  }
  const kept = filterHostedTurnMessages({
    messages,
    getText: (message) => {
      return _messageText(message.content);
    },
    getConsentText: (_message, text) => {
      return ChatMentionToken.toModelText(text, getGadgetTypeName);
    },
  });
  const keptAssistant = kept.some((entry) => {
    return entry.message === assistant;
  });
  const hasUser = kept.some((entry) => {
    return entry.message.role === "user" && entry.text.length > 0;
  });
  return keptAssistant && hasUser ? kept.map(prop("message")) : undefined;
}

/**
 * Finds the reply to title from: the latest one, when it has content and its
 * question may leave the device. A canceled turn leaves an empty reply that
 * carries no offline mark, so titling from it could send an offline question
 * to the hosted model.
 */
function _findTitleableAssistant(
  messages: readonly ThreadMessageLike[],
): ThreadMessageLike | undefined {
  const assistant = messages.findLast(propEq("role", "assistant"));
  return assistant &&
    !HostedUserMessage.isExcluded(assistant.metadata) &&
    assistant.content.length > 0
    ? assistant
    : undefined;
}

/**
 * Requests a stored reply's title with the redactor selected for that turn.
 * The runtime calls it after the thread write succeeds.
 */
export function requestStoredSessionTitle(
  options: Readonly<RequestStoredSessionTitleOptions>,
): void {
  const { sessions, mask } = options;
  if (!sessions || !mask) {
    return;
  }
  const session = sessions.index.sessions[options.sessionId];
  const assistant = _findTitleableAssistant(options.messages);
  if (!session?.titleIsPlaceholder || !assistant) {
    return;
  }
  const isOffline = OfflineAnswerMessage.isOfflineAnswer(assistant.metadata);
  const titleMessages = _selectTitleMessages({
    messages: options.messages,
    assistant,
    isOffline,
  });
  if (!titleMessages) {
    return;
  }
  void requestChatSessionTitle({
    sessionId: options.sessionId,
    kind: session.kind,
    workspaceId: options.workspaceId,
    excerpt: buildChatSessionTitleExcerpt({
      messages: titleMessages,
      mask,
      offlineAnswerText: OfflineAnswerMessage.hostedContent,
    }),
    locale: options.locale,
    placeholder: options.placeholders[session.kind],
    isOffline,
    post: APIClient.post,
    completeOffline: OfflineChatEngineStore.complete,
    setSessionTitle: sessions.setSessionTitle,
  }).catch(() => {
    // The stored placeholder remains the fallback title.
    return undefined;
  });
}
