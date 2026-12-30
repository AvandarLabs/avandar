import { devLogOfflineChat } from "@/components/ChatPanel/offlineChatHelpers/devLogOfflineChat";
import { ChatAnalyticsPayloads } from "@/components/ChatPanel/useAvandarChatRuntime/ChatAnalyticsPayloads/ChatAnalyticsPayloads";
import {
  checkUserMessageConsent,
  type ApprovedHostedDecision,
} from "@/components/ChatPanel/useAvandarChatRuntime/createChatModelAdapter/checkUserMessageConsent";
import {
  makeFilteredHostedTurnMessagesFromThread,
  getLatestUserMessageForConsent,
  restoreMentionTokensFromLocalText,
} from "@/components/ChatPanel/useAvandarChatRuntime/createChatModelAdapter/hostedTurnConsentHelpers";
import { preparePendingConsentAcks } from "@/components/ChatPanel/useAvandarChatRuntime/createChatModelAdapter/preparePendingConsentAcks";
import {
  prepareTurnMessages,
  type ThreadMessages,
  type TurnMessages,
} from "@/components/ChatPanel/useAvandarChatRuntime/createChatModelAdapter/prepareTurnMessages";
import { loadConversationCopy } from "@/components/ChatPanel/useAvandarChatRuntime/loadConversationCopy/loadConversationCopy";
import {
  PendingHostedConsent,
  type PendingHostedConsentEntry,
  type PendingHostedConsentScope,
} from "@/components/ChatPanel/useAvandarChatRuntime/PendingHostedConsent";
import { resolveChatRuntimeMode } from "@/components/ChatPanel/useAvandarChatRuntime/resolveChatRuntimeMode/resolveChatRuntimeMode";
import { shouldSkipUserMessageConsent } from "@/components/ChatPanel/useAvandarChatRuntime/shouldSkipUserMessageConsent/shouldSkipUserMessageConsent";
import { AnalyticsClient } from "@/lib/analytics/AnalyticsClient";
import { runUntilAborted } from "@/lib/utils/runUntilAborted";
import { LocalChatModelStore } from "@/stores/LocalChatModelStore/LocalChatModelStore";
import { OfflineModeStore } from "@/stores/OfflineModeStore/OfflineModeStore";
import type { HostedUserMessageDecision } from "$/agent/HostedUserMessage/HostedUserMessage";
import type { ChatClientMessage } from "$/models/chat/ChatClientMessage/ChatClientMessage";
import type { ChatPageContext } from "$/models/chat/ChatPageContext/ChatPageContext";
import type { Gadget } from "$/models/gadgets/Gadget/Gadget";
import type { User } from "$/models/User/User";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { ConsentAck } from "$/types/chat.types";
import type { ChatRuntimeMode } from "$/types/offlineChat.types";
import type { ChatRuntimeCopy } from "@/components/ChatPanel/useAvandarChatRuntime/chatRuntimeTurnHelpers";
import type { ChatModelRunResult } from "@assistant-ui/react";

/** Returns the initial cloud vs local runtime mode without side effects. */
export function getInitialChatRuntimeMode(): ChatRuntimeMode {
  return resolveChatRuntimeMode({
    navigatorOnLine: navigator.onLine,
    isOfflineModeOn: OfflineModeStore.isOn(),
    isBundleDownloaded: LocalChatModelStore.isBundleDownloaded(),
  });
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

type PrepareTurnConsentOptions = {
  messages: ThreadMessages;
  turnMessages: TurnMessages;
  isAgentTurn: boolean;
  currentUser: User.T | undefined;
  workspaceId: Workspace.Id;
  messageNotSentText: string;
  isGenerationStale: () => boolean;
  isTurnAbandoned: () => boolean;
  abortSignal: AbortSignal;
  pendingHostedConsent?: ReadonlyMap<string, PendingHostedConsentEntry>;
  pendingScope: Readonly<PendingHostedConsentScope>;
  onHostedDecision: (decision: HostedUserMessageDecision | undefined) => void;
};

function _buildLatestHostedDecision(
  options: Readonly<{
    decision: ApprovedHostedDecision | undefined;
    latestModelText: string | undefined;
    isAgentTurn: boolean;
    gadgetContext: TurnMessages["gadgetContext"];
  }>,
): ApprovedHostedDecision | undefined {
  const { decision, latestModelText } = options;
  if (!decision) {
    return undefined;
  }
  if (decision.text === undefined || latestModelText === undefined) {
    return { status: "approved" };
  }
  const text = options.isAgentTurn
    ? restoreMentionTokensFromLocalText({
        text: decision.text,
        originalTokenText: latestModelText,
        gadgetContext: options.gadgetContext,
      })
    : decision.text;
  return { status: "approved", text };
}

type PrepareTurnConsentResult =
  | {
      status: "ok";
      turnMessages: TurnMessages;
      lastUserMessage: ChatClientMessage.T | undefined;
      consumeConsentAcks: () => ConsentAck[];
    }
  | { status: "stop"; result: ChatModelRunResult };

function _buildFilteredTurn(
  options: Readonly<{
    turn: Readonly<PrepareTurnConsentOptions>;
    latestUser: ReturnType<typeof getLatestUserMessageForConsent>;
    decision: ApprovedHostedDecision | undefined;
  }>,
) {
  const { turn, latestUser, decision } = options;
  const latestDecision = _buildLatestHostedDecision({
    decision,
    latestModelText: latestUser?.modelText,
    isAgentTurn: turn.isAgentTurn,
    gadgetContext: turn.turnMessages.gadgetContext,
  });
  const messages = PendingHostedConsent.applyToMessages({
    messages: turn.messages,
    pending: turn.pendingHostedConsent,
    scope: turn.pendingScope,
  });
  return makeFilteredHostedTurnMessagesFromThread({
    messages,
    turnMessages: turn.turnMessages,
    isAgentTurn: turn.isAgentTurn,
    latestUserIndex: latestUser?.index ?? -1,
    latestDecision,
    latestLocalText: decision?.text,
  });
}

async function _finalizeTurnConsent(
  options: Readonly<{
    turn: Readonly<PrepareTurnConsentOptions>;
    latestUser: ReturnType<typeof getLatestUserMessageForConsent>;
    decision: ApprovedHostedDecision | undefined;
    ackToken: string | undefined;
  }>,
): Promise<PrepareTurnConsentResult> {
  const { turn, latestUser, decision, ackToken } = options;
  const filtered = _buildFilteredTurn({ turn, latestUser, decision });
  const consumeConsentAcks = await preparePendingConsentAcks({
    consentMessages: filtered.consentMessages,
    workspaceId: turn.workspaceId,
    userId: turn.currentUser?.id,
    latestAckToken: ackToken,
  });
  if (turn.isTurnAbandoned()) {
    return { status: "stop", result: { content: [] } };
  }
  const lastUserMessage =
    latestUser && decision?.text !== undefined
      ? { ...latestUser.consentMessage, content: decision.text }
      : latestUser?.consentMessage;
  return {
    status: "ok",
    turnMessages: filtered.turnMessages,
    lastUserMessage,
    consumeConsentAcks,
  };
}

function _buildDecisionForwarder(
  options: Readonly<{
    turn: Readonly<PrepareTurnConsentOptions>;
    latestUser: ReturnType<typeof getLatestUserMessageForConsent>;
  }>,
): (rawDecision: HostedUserMessageDecision) => void {
  const { turn, latestUser } = options;
  const isTrailingUser =
    latestUser !== undefined && latestUser.index === turn.messages.length - 1;
  return (rawDecision) => {
    if (!isTrailingUser) {
      return;
    }
    if (rawDecision.status === "excluded") {
      turn.onHostedDecision(rawDecision);
      return;
    }
    turn.onHostedDecision(
      getInitialChatRuntimeMode().kind === "local"
        ? undefined
        : _buildLatestHostedDecision({
            decision: rawDecision,
            latestModelText: latestUser.modelText,
            isAgentTurn: turn.isAgentTurn,
            gadgetContext: turn.turnMessages.gadgetContext,
          }),
    );
  };
}

/**
 * Checks the latest user message's consent, filters earlier hosted history
 * through the consent boundary, and prepares single-use ack claims.
 */
export async function prepareTurnConsent(
  options: Readonly<PrepareTurnConsentOptions>,
): Promise<PrepareTurnConsentResult> {
  if (options.isTurnAbandoned()) {
    return { status: "stop", result: { content: [] } };
  }
  const latestUser = getLatestUserMessageForConsent({
    messages: options.messages,
    gadgetContext: options.turnMessages.gadgetContext,
    isAgentTurn: options.isAgentTurn,
  });
  const consentCheck = await checkUserMessageConsent({
    lastUserMessage: latestUser?.consentMessage,
    lastUserMetadata: latestUser?.metadata,
    currentUser: options.currentUser,
    workspaceId: options.workspaceId,
    isGenerationStale: options.isGenerationStale,
    messageNotSentText: options.messageNotSentText,
    signal: options.abortSignal,
    onDecision: _buildDecisionForwarder({ turn: options, latestUser }),
  });
  if (consentCheck.status === "stop" || options.isTurnAbandoned()) {
    return consentCheck.status === "stop"
      ? consentCheck
      : { status: "stop", result: { content: [] } };
  }
  return _finalizeTurnConsent({
    turn: options,
    latestUser,
    decision: consentCheck.decision,
    ackToken: consentCheck.ackToken,
  });
}

type StartTurnConsentTrackerOptions = {
  pendingHostedConsent: Map<string, PendingHostedConsentEntry>;
  messages: ThreadMessages;
  assistantMessageId: string | undefined;
  userMessageId: string | undefined;
  workspaceId: Workspace.Id;
  userId: User.Id | undefined;
  sessionId: string | undefined;
  generation: number;
  isGenerationStale: () => boolean;
  isTurnAbandoned: () => boolean;
};

/**
 * Gives `_runChatModelTurn` a hosted-consent tracker scoped to the current
 * turn and drops pending entries for messages removed from the thread.
 */
export function startTurnConsentTracker(
  params: Readonly<StartTurnConsentTrackerOptions>,
): ReturnType<typeof PendingHostedConsent.createTurnTracker> {
  const tracker = PendingHostedConsent.createTurnTracker({
    pending: params.pendingHostedConsent,
    scope: {
      workspaceId: params.workspaceId,
      userId: params.userId,
      sessionId: params.sessionId,
      generation: params.generation,
    },
    assistantMessageId: params.assistantMessageId,
    userMessageId: params.userMessageId,
    isGenerationStale: params.isGenerationStale,
    isTurnAbandoned: params.isTurnAbandoned,
  });
  PendingHostedConsent.prune({
    pending: params.pendingHostedConsent,
    messages: params.messages,
    scope: tracker.scope,
  });
  return tracker;
}

/**
 * Loads the conversation-language copy for `_executeTrackedChatModelTurn`.
 * The load stops blocking the turn if `abortSignal` fires.
 */
export function loadTurnConversationCopy(
  options: Readonly<{
    abortSignal: AbortSignal;
    appCopy: ChatRuntimeCopy;
    messages: ThreadMessages;
  }>,
): Promise<ChatRuntimeCopy> {
  return runUntilAborted({
    signal: options.abortSignal,
    operation: () => {
      return loadConversationCopy({
        appCopy: options.appCopy,
        messages: options.messages,
      });
    },
  });
}

/**
 * Prepares turn messages and applies the hosted consent boundary under
 * `abortSignal`, returning immediately if the turn is aborted mid-flight.
 */
export function prepareAndConsentTurn(
  options: Readonly<
    Omit<PrepareTurnConsentOptions, "turnMessages"> & {
      attachedRefs: readonly Gadget.Ref[];
    }
  >,
): Promise<PrepareTurnConsentResult> {
  return runUntilAborted({
    signal: options.abortSignal,
    operation: async () => {
      const turnMessages = await prepareTurnMessages({
        messages: options.messages,
        attachedRefs: options.attachedRefs,
        workspaceId: options.workspaceId,
        isAgentTurn: options.isAgentTurn,
      });
      return prepareTurnConsent({ ...options, turnMessages });
    },
  });
}

/** Resolves local vs cloud runtime mode and logs `chat.message_sent`. */
export function resolveModeAndLogTurn(
  options: Readonly<ResolveModeAndLogTurnOptions>,
): {
  isLocalMode: boolean;
  analyticsApp: ReturnType<typeof ChatAnalyticsPayloads.toAnalyticsApp>;
} {
  const initialRuntimeMode = getInitialChatRuntimeMode();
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
