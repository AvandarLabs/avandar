import { devLogOfflineChat } from "@/components/ChatPanel/offlineChatHelpers/devLogOfflineChat";
import { ChatAnalyticsPayloads } from "@/components/ChatPanel/useAvandarChatRuntime/ChatAnalyticsPayloads/ChatAnalyticsPayloads";
import { resolveChatRuntimeMode } from "@/components/ChatPanel/useAvandarChatRuntime/resolveChatRuntimeMode/resolveChatRuntimeMode";
import { shouldSkipUserMessageConsent } from "@/components/ChatPanel/useAvandarChatRuntime/shouldSkipUserMessageConsent/shouldSkipUserMessageConsent";
import { decideIfDataCanCrossBoundary } from "@/components/privacy/privacy-helpers/decideIfDataCanCrossBoundary";
import { detectBias } from "@/components/privacy/privacy-helpers/detectBias/detectBias";
import { PendingAcks } from "@/components/privacy/privacy-helpers/PendingAcks";
import { AnalyticsClient } from "@/lib/analytics/AnalyticsClient";
import { LocalChatModelStore } from "@/stores/LocalChatModelStore/LocalChatModelStore";
import { OfflineModeStore } from "@/stores/OfflineModeStore/OfflineModeStore";
import type { ChatClientMessage } from "$/models/chat/ChatClientMessage/ChatClientMessage";
import type { ChatPageContext } from "$/models/chat/ChatPageContext/ChatPageContext";
import type { User } from "$/models/User/User";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { ConsentAck } from "$/types/chat.types";
import type { ChatRuntimeMode } from "$/types/offlineChat.types";
import type { ChatModelRunResult } from "@assistant-ui/react";

type CheckUserMessageConsentOptions = {
  lastUserMessage: ChatClientMessage.T | undefined;
  currentUser: User.T | undefined;
  workspaceId: Workspace.Id;
  isGenerationStale: () => boolean;
  messageNotSentText: string;
  signal?: AbortSignal;
};

/** Checks the latest user message for PII/bias and obtains consent. */
export async function checkUserMessageConsent(
  options: Readonly<CheckUserMessageConsentOptions>,
): Promise<{ status: "ok" } | { status: "stop"; result: ChatModelRunResult }> {
  const { lastUserMessage, currentUser, workspaceId } = options;
  if (
    !lastUserMessage ||
    shouldSkipUserMessageConsent(lastUserMessage.content) ||
    !currentUser
  ) {
    return { status: "ok" };
  }
  const biasResult = detectBias(lastUserMessage.content);
  if (biasResult.hits.length === 0) {
    return { status: "ok" };
  }
  const consent = await decideIfDataCanCrossBoundary({
    text: lastUserMessage.content,
    context: "user_message_text",
    workspaceId,
    userId: currentUser.id,
    signal: options.signal,
  });
  if (options.signal?.aborted || options.isGenerationStale()) {
    return { status: "stop", result: { content: [] } };
  }
  if (!consent.approved) {
    return {
      status: "stop",
      result: {
        content: [{ type: "text" as const, text: options.messageNotSentText }],
      },
    };
  }
  return { status: "ok" };
}

/** Prepares the claims for outgoing messages without consuming any tokens. */
export async function preparePendingConsentAcks(
  consentMessages: readonly ChatClientMessage.T[],
): Promise<() => ConsentAck[]> {
  const claims = await Promise.all(
    consentMessages.map(async (message) => {
      return message.role === "user"
        ? PendingAcks.prepareAckForText(message.content)
        : undefined;
    }),
  );
  return () => {
    return claims.flatMap((claim, messageIndex): ConsentAck[] => {
      const ackToken = claim?.();
      return ackToken
        ? [{ ackToken, scope: { kind: "message_index", index: messageIndex } }]
        : [];
    });
  };
}

type LogChatMessageSentOptions = {
  lastUserMessage: ChatClientMessage.T | undefined;
  workspaceId: Workspace.Id;
  analyticsApp: ReturnType<typeof ChatAnalyticsPayloads.toAnalyticsApp>;
  pageContext: ChatPageContext.T;
  runtimeMode: ChatRuntimeMode;
  mentionCount: number | undefined;
  attachedCount: number | undefined;
};

function _logChatMessageSent(
  options: Readonly<LogChatMessageSentOptions>,
): void {
  const { lastUserMessage } = options;
  if (
    !lastUserMessage ||
    shouldSkipUserMessageConsent(lastUserMessage.content)
  ) {
    return;
  }
  void AnalyticsClient.logEvent({
    event: "chat.message_sent",
    workspaceId: options.workspaceId,
    app: options.analyticsApp,
    payload: ChatAnalyticsPayloads.fromMessage({
      content: lastUserMessage.content,
      pageContext: options.pageContext,
      runtimeMode: options.runtimeMode,
      mentionCount: options.mentionCount,
      attachedCount: options.attachedCount,
    }),
  });
}

type ResolveModeAndLogTurnOptions = {
  workspaceId: Workspace.Id;
  pageContext: ChatPageContext.T;
  isAgentTurn: boolean;
  attachedCount: number;
  mentionCount: number | undefined;
  lastUserMessage: ChatClientMessage.T | undefined;
};

/** Resolves local vs cloud runtime mode and logs `chat.message_sent`. */
export function resolveModeAndLogTurn(
  options: Readonly<ResolveModeAndLogTurnOptions>,
): {
  isLocalMode: boolean;
  analyticsApp: ReturnType<typeof ChatAnalyticsPayloads.toAnalyticsApp>;
} {
  const initialRuntimeMode = resolveChatRuntimeMode({
    navigatorOnLine: navigator.onLine,
    isOfflineModeOn: OfflineModeStore.isOn(),
    isBundleDownloaded: LocalChatModelStore.isBundleDownloaded(),
  });
  devLogOfflineChat("useAvandarChatRuntime:mode", {
    mode: initialRuntimeMode,
    navigatorOnLine: navigator.onLine,
    pageContext: options.pageContext,
  });
  const analyticsApp = ChatAnalyticsPayloads.toAnalyticsApp(
    options.pageContext,
  );
  _logChatMessageSent({
    lastUserMessage: options.lastUserMessage,
    workspaceId: options.workspaceId,
    analyticsApp,
    pageContext: options.pageContext,
    runtimeMode: initialRuntimeMode,
    mentionCount: options.mentionCount,
    attachedCount: options.isAgentTurn ? options.attachedCount : undefined,
  });
  return { isLocalMode: initialRuntimeMode.kind === "local", analyticsApp };
}
