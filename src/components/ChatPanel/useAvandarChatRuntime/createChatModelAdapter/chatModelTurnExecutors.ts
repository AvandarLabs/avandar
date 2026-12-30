import { ChatPageContext } from "$/models/chat/ChatPageContext/ChatPageContext";
import { isDesktop } from "$/platform/isDesktop";
import { APIClient } from "@/clients/APIClient";
import { OfflineAnswerMessage } from "@/components/ChatPanel/OfflineAnswerMessage/OfflineAnswerMessage";
import { applyChatModelTurnResponse } from "@/components/ChatPanel/useAvandarChatRuntime/applyChatModelTurnResponse/applyChatModelTurnResponse";
import {
  buildRetryContext,
  chatMessagesKey,
} from "@/components/ChatPanel/useAvandarChatRuntime/chatRuntimeTurnHelpers";
import { runLocalChatTurn } from "@/components/ChatPanel/useAvandarChatRuntime/createChatModelAdapter/runLocalChatTurn";
import { isAgentAccessDenied } from "@/components/ChatPanel/useAvandarChatRuntime/isAgentAccessDenied";
import { isNetworkChatFailure } from "@/components/ChatPanel/useAvandarChatRuntime/isNetworkChatFailure";
import { offerOfflineChatFallback } from "@/components/ChatPanel/useAvandarChatRuntime/offerOfflineChatFallback";
import { resolveChatRuntimeMode } from "@/components/ChatPanel/useAvandarChatRuntime/resolveChatRuntimeMode/resolveChatRuntimeMode";
import { i18n } from "@/i18n/i18n";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { runUntilAborted } from "@/lib/utils/runUntilAborted";
import { LocalChatModelStore } from "@/stores/LocalChatModelStore/LocalChatModelStore";
import type { PluginAiToolDeclaration } from "$/agent/dataAgent/pluginAiTools.types";
import type { ChatClientMessage } from "$/models/chat/ChatClientMessage/ChatClientMessage";
import type { ChatResponse } from "$/models/chat/ChatResponse/ChatResponse";
import type { User } from "$/models/User/User";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { ConsentAck } from "$/types/chat.types";
import type { ChatSessionKind } from "@/components/ChatPanel/ChatSessionIndex/ChatSessionIndex";
import type { ChatAnalyticsPayloads } from "@/components/ChatPanel/useAvandarChatRuntime/ChatAnalyticsPayloads/ChatAnalyticsPayloads";
import type { ChatRuntimeCopy } from "@/components/ChatPanel/useAvandarChatRuntime/chatRuntimeTurnHelpers";
import type {
  CreateChatModelAdapterOptions,
  TurnContextSnapshot,
} from "@/components/ChatPanel/useAvandarChatRuntime/createChatModelAdapter/createChatModelAdapter";
import type { preparePendingConsentAcks } from "@/components/ChatPanel/useAvandarChatRuntime/createChatModelAdapter/preparePendingConsentAcks";
import type { TurnMessages } from "@/components/ChatPanel/useAvandarChatRuntime/createChatModelAdapter/prepareTurnMessages";
import type { DataAgentTurnOptions } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/dataAgentTurnHelpers/dataAgentTurnHelpers";
import type { DashboardEditorAppState } from "@/views/DashboardApp/DashboardEditorStateManager/DashboardEditorStateManager";
import type { ChatModelRunResult } from "@assistant-ui/react";

type FailureRecoveryOptions = Readonly<{
  error: unknown;
  signal: AbortSignal | undefined;
  isGenerationStale: () => boolean;
  copy: ChatRuntimeCopy;
  runOfflineTurn: () => Promise<ChatModelRunResult>;
}>;

type HostedChatPostTurnOptions = Readonly<{
  adapterOptions: Readonly<CreateChatModelAdapterOptions>;
  abortSignal: AbortSignal;
  workspaceId: Workspace.Id;
  hostedChatMessages: readonly ChatClientMessage.T[];
  pageContext: ChatPageContext.T;
  sessionKind: ChatSessionKind;
  consentAcks: readonly ConsentAck[];
  isGenerationStale: () => boolean;
  applyResponseIfCurrent: (
    response: ChatResponse.T,
  ) => Promise<ChatModelRunResult>;
  runOfflineTurn: () => Promise<ChatModelRunResult>;
}>;

function _isAbortError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    (error as { name?: unknown }).name === "AbortError"
  );
}

function _identityTitleMask(text: string): string {
  return text;
}

type CreateApplyResponseIfCurrentOptions = {
  adapterOptions: Readonly<CreateChatModelAdapterOptions>;
  turnMessages: TurnMessages;
  currentUser: User.T | undefined;
  currentPageContext: ChatPageContext.T;
  workspaceId: Workspace.Id;
  abortSignal?: AbortSignal;
  isGenerationStale: () => boolean;
  finishIfCurrent: (result: ChatModelRunResult) => ChatModelRunResult;
};

/** Inputs assembled once a turn passes consent and is ready to dispatch. */
export type DispatchTurnArgs = Readonly<{
  options: Readonly<CreateChatModelAdapterOptions>;
  /** The chat's copy, with the assistant's sentences in its language. */
  copy: ChatRuntimeCopy;
  snapshot: TurnContextSnapshot;
  turnMessages: TurnMessages;
  consumeConsentAcks: Awaited<ReturnType<typeof preparePendingConsentAcks>>;
  getPluginAiTools: () => readonly PluginAiToolDeclaration[];
  analyticsApp: ReturnType<typeof ChatAnalyticsPayloads.toAnalyticsApp>;
  isLocalMode: boolean;
  abortSignal: AbortSignal;
  conversationScope: object;
}>;

/** Assembles `DataAgentTurnOptions` for `createChatModelAdapter` dispatch. */
export function makeDataAgentTurnOptionsFromDispatch(
  args: DispatchTurnArgs,
): DataAgentTurnOptions {
  const { options, snapshot, turnMessages } = args;
  return {
    apiMessages: turnMessages.apiMessages,
    gadgetContext: turnMessages.gadgetContext,
    workspaceId: snapshot.workspaceId,
    currentUser: snapshot.currentUser,
    chatGeneration: snapshot.generation,
    conversationScope: args.conversationScope,
    isStale: snapshot.isGenerationStale,
    abortSignal: args.abortSignal,
    copy: args.copy,
    titleMaskRef: options.titleMaskRef,
    parseSqlRef: options.parseSqlRef,
    dataExplorerDispatch: options.dataExplorerDispatch,
    chatPanelDispatch: options.chatPanelDispatch,
    getPluginAiTools: args.getPluginAiTools,
    workspaceSlug: snapshot.workspaceSlug,
    analyticsApp: args.analyticsApp,
    dashboardEditor: {
      activeDashboardId: snapshot.currentDashboardEditorState.activeDashboardId,
      dispatch: options.dashboardEditorDispatch,
      getState: () => {
        return options.dashboardEditorStateRef.current;
      },
    },
    sessionId: snapshot.sessionId,
  };
}

/** Builds the response applicator, which skips abandoned turns. */
export function createApplyResponseIfCurrent(
  options: Readonly<CreateApplyResponseIfCurrentOptions>,
): (response: ChatResponse.T) => Promise<ChatModelRunResult> {
  const { adapterOptions, turnMessages, abortSignal } = options;
  const isAbandoned = (): boolean => {
    return (
      Boolean(abortSignal?.aborted) ||
      options.isGenerationStale() ||
      adapterOptions.workspaceIdRef.current !== options.workspaceId
    );
  };
  return async (response) => {
    if (isAbandoned()) {
      return { content: [] };
    }
    const applied = await applyChatModelTurnResponse({
      response,
      apiMessages: turnMessages.localMessages,
      questionLabel: turnMessages.questionLabel,
      currentUser: options.currentUser,
      currentPageContext: options.currentPageContext,
      pageContextRef: adapterOptions.pageContextRef,
      workspaceId: options.workspaceId,
      signal: abortSignal,
      isGenerationStale: isAbandoned,
      copyRef: adapterOptions.copyRef,
      parseSqlRef: adapterOptions.parseSqlRef,
      dashboardEditorStateRef: adapterOptions.dashboardEditorStateRef,
      dataExplorerDispatch: adapterOptions.dataExplorerDispatch,
      dashboardEditorDispatch: adapterOptions.dashboardEditorDispatch,
      chatPanelDispatch: adapterOptions.chatPanelDispatch,
    });
    return isAbandoned() ? { content: [] } : options.finishIfCurrent(applied);
  };
}

/** Handles a failed hosted chat post, offering offline fallback when viable. */
export async function recoverFromChatFailure(
  options: FailureRecoveryOptions,
): Promise<ChatModelRunResult> {
  const { error, signal, isGenerationStale, copy, runOfflineTurn } = options;
  if (signal?.aborted || isGenerationStale()) {
    return { content: [] };
  }
  const fallbackMode = resolveChatRuntimeMode({
    navigatorOnLine: navigator.onLine,
    isOfflineModeOn: false,
    isBundleDownloaded: LocalChatModelStore.isBundleDownloaded(),
    chatPostFailed: isNetworkChatFailure(error),
  });
  if (fallbackMode.kind === "offer_local_fallback") {
    const accepted = await offerOfflineChatFallback({
      title: copy.fallbackTitle,
      message: copy.fallbackMessage,
      action: copy.fallbackAction,
      signal,
    });
    if (signal?.aborted || isGenerationStale()) {
      return { content: [] };
    }
    if (accepted) {
      return runOfflineTurn();
    }
  }
  throw error;
}

type RunHostedAgentTurnOptions = {
  dataAgentTurn: DataAgentTurnOptions;
  pathname: string;
  chatPageContext: ChatPageContext.T;
  dashboardEditorState: DashboardEditorAppState;
  isGenerationStale: () => boolean;
  finishIfCurrent: (result: ChatModelRunResult) => ChatModelRunResult;
  copy: ChatRuntimeCopy;
  runOfflineTurn: () => Promise<ChatModelRunResult>;
};

async function _recoverHostedAgentFailure(
  options: Readonly<{
    turn: Readonly<RunHostedAgentTurnOptions>;
    error: unknown;
    isAbandoned: () => boolean;
  }>,
): Promise<ChatModelRunResult> {
  const { turn, error, isAbandoned } = options;
  try {
    return await recoverFromChatFailure({
      error,
      signal: turn.dataAgentTurn.abortSignal,
      isGenerationStale: turn.isGenerationStale,
      copy: turn.copy,
      runOfflineTurn: turn.runOfflineTurn,
    });
  } catch (recoveredError) {
    if (isAbandoned()) {
      return { content: [] };
    }
    if (_isAbortError(recoveredError)) {
      throw recoveredError;
    }
    const text = isAgentAccessDenied(recoveredError)
      ? turn.copy.agentAccessDenied
      : turn.copy.agentUnavailable;
    return { content: [{ type: "text", text }] };
  }
}

/** Runs a data-agent turn with lazy loading and friendly failure recovery. */
export async function runHostedAgentTurn(
  options: Readonly<RunHostedAgentTurnOptions>,
): Promise<ChatModelRunResult> {
  const isAbandoned = (): boolean => {
    return (
      Boolean(options.dataAgentTurn.abortSignal?.aborted) ||
      options.isGenerationStale()
    );
  };
  try {
    const { runDataAgentTurn } =
      await import("@/components/ChatPanel/useAvandarChatRuntime/runDataAgentTurn/runDataAgentTurn");
    if (isAbandoned()) {
      return { content: [] };
    }
    return options.finishIfCurrent(
      await runDataAgentTurn(options.dataAgentTurn, {
        pathname: options.pathname,
        chatPageContext: options.chatPageContext,
        dashboardEditorState: options.dashboardEditorState,
      }),
    );
  } catch (error) {
    return isAbandoned()
      ? { content: [] }
      : _recoverHostedAgentFailure({ turn: options, error, isAbandoned });
  }
}

type RunOfflineModelTurnOptions = {
  adapterOptions: Readonly<CreateChatModelAdapterOptions>;
  copy: ChatRuntimeCopy;
  dataAgentTurn: DataAgentTurnOptions;
  turnMessages: TurnMessages;
  sessionKind: ChatSessionKind;
  pathname: string;
  pageContext: ChatPageContext.T;
  dashboardEditorState: DashboardEditorAppState;
  isGenerationStale: () => boolean;
  finishIfCurrent: (result: ChatModelRunResult) => ChatModelRunResult;
  applyResponseIfCurrent: (
    response: ChatResponse.T,
  ) => Promise<ChatModelRunResult>;
};

/** Runs the offline chat turn and marks its result as an offline answer. */
export async function runOfflineModelTurn(
  options: Readonly<RunOfflineModelTurnOptions>,
): Promise<ChatModelRunResult> {
  const { adapterOptions, pageContext } = options;
  const result = await runLocalChatTurn({
    dataAgentTurn: {
      ...options.dataAgentTurn,
      apiMessages: options.turnMessages.localTokenMessages,
      questionLabel: options.turnMessages.questionLabel,
    },
    pipelineMessages: options.turnMessages.localMessages,
    isCaseDesign: options.sessionKind === "case-design",
    page: {
      pathname: options.pathname,
      chatPageContext: pageContext,
      dashboardEditorState: options.dashboardEditorState,
    },
    workspace: adapterOptions.workspaceRef.current,
    pageContext,
    copy: options.copy,
    isGenerationStale: options.isGenerationStale,
    finishIfCurrent: options.finishIfCurrent,
    applyResponseIfCurrent: options.applyResponseIfCurrent,
  });
  if (
    options.dataAgentTurn.abortSignal?.aborted ||
    options.isGenerationStale()
  ) {
    return { content: [] };
  }
  if (
    adapterOptions.titleMaskRef &&
    adapterOptions.titleMaskRef.current === undefined &&
    pageContext.app !== "data-explorer"
  ) {
    adapterOptions.titleMaskRef.current = _identityTitleMask;
  }
  return OfflineAnswerMessage.mark(result);
}

function _buildHostedChatPostContext(options: HostedChatPostTurnOptions) {
  const currentMessagesKey = chatMessagesKey(options.hostedChatMessages);
  const cachedTurn = options.adapterOptions.lastTurnRef.current;
  const retryContext =
    cachedTurn && cachedTurn.messagesKey === currentMessagesKey
      ? buildRetryContext(cachedTurn.response)
      : undefined;
  const hostedPageContext =
    options.sessionKind === "case-design"
      ? ChatPageContext.createCaseManagerViewContext()
      : options.pageContext;
  const supportsDashboardMaps =
    options.sessionKind !== "case-design" && !isDesktop();
  return {
    currentMessagesKey,
    context: hostedPageContext,
    optionalFields: {
      ...(supportsDashboardMaps ? { supportsDashboardMaps: true } : {}),
      // The wizard speaks before the user has typed anything to follow.
      ...(options.sessionKind === "case-design"
        ? { appLocale: i18n.locale || DEFAULT_LOCALE }
        : {}),
      ...(options.consentAcks.length > 0
        ? { consentAcks: [...options.consentAcks] }
        : {}),
      ...(retryContext ? { retryContext } : {}),
    },
  };
}

/** Posts a turn to the hosted `chat/:workspaceId/messages` endpoint. */
export async function runHostedChatPostTurn(
  options: HostedChatPostTurnOptions,
): Promise<ChatModelRunResult> {
  const { adapterOptions } = options;
  const { currentMessagesKey, context, optionalFields } =
    _buildHostedChatPostContext(options);
  try {
    const response = await runUntilAborted({
      signal: options.abortSignal,
      operation: () => {
        return APIClient.post({
          route: "chat/:workspaceId/messages",
          pathParams: { workspaceId: options.workspaceId },
          body: {
            messages: [...options.hostedChatMessages],
            context,
            ...optionalFields,
          },
        });
      },
    });
    if (options.abortSignal?.aborted || options.isGenerationStale()) {
      return { content: [] };
    }
    if (adapterOptions.titleMaskRef) {
      adapterOptions.titleMaskRef.current = _identityTitleMask;
    }
    adapterOptions.lastTurnRef.current = {
      messagesKey: currentMessagesKey,
      response,
    };
    return options.applyResponseIfCurrent(response);
  } catch (error) {
    return recoverFromChatFailure({
      error,
      signal: options.abortSignal,
      isGenerationStale: options.isGenerationStale,
      copy: adapterOptions.copyRef.current,
      runOfflineTurn: options.runOfflineTurn,
    });
  }
}
