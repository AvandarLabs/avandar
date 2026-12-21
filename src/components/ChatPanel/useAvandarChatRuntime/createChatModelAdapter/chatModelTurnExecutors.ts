import { ChatPageContext } from "$/models/chat/ChatPageContext/ChatPageContext";
import { APIClient } from "@/clients/APIClient";
import { OfflineAnswerMessage } from "@/components/ChatPanel/OfflineAnswerMessage/OfflineAnswerMessage";
import { applyChatModelTurnResponse } from "@/components/ChatPanel/useAvandarChatRuntime/applyChatModelTurnResponse";
import {
  buildRetryContext,
  chatMessagesKey,
} from "@/components/ChatPanel/useAvandarChatRuntime/chatRuntimeTurnHelpers";
import { runLocalChatTurn } from "@/components/ChatPanel/useAvandarChatRuntime/createChatModelAdapter/runLocalChatTurn";
import {
  makeDashboardSnapshot,
  type DashboardSnapshot,
} from "@/components/ChatPanel/useAvandarChatRuntime/dashboardBlocks/dashboardSnapshot/dashboardSnapshot";
import { isAgentAccessDenied } from "@/components/ChatPanel/useAvandarChatRuntime/isAgentAccessDenied";
import { isNetworkChatFailure } from "@/components/ChatPanel/useAvandarChatRuntime/isNetworkChatFailure";
import { offerOfflineChatFallback } from "@/components/ChatPanel/useAvandarChatRuntime/offerOfflineChatFallback";
import { resolveChatRuntimeMode } from "@/components/ChatPanel/useAvandarChatRuntime/resolveChatRuntimeMode/resolveChatRuntimeMode";
import { LocalChatModelStore } from "@/stores/LocalChatModelStore/LocalChatModelStore";
import type { ChatClientMessage } from "$/models/chat/ChatClientMessage/ChatClientMessage";
import type { ChatResponse } from "$/models/chat/ChatResponse/ChatResponse";
import type { User } from "$/models/User/User";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { ConsentAck } from "$/types/chat.types";
import type { ChatSessionKind } from "@/components/ChatPanel/ChatSessionIndex/ChatSessionIndex";
import type {
  ChatRuntimeCopy,
  RetryContextSource,
} from "@/components/ChatPanel/useAvandarChatRuntime/chatRuntimeTurnHelpers";
import type { CreateChatModelAdapterOptions } from "@/components/ChatPanel/useAvandarChatRuntime/createChatModelAdapter/createChatModelAdapter";
import type { TurnMessages } from "@/components/ChatPanel/useAvandarChatRuntime/createChatModelAdapter/prepareTurnMessages";
import type { DataAgentTurnOptions } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/dataAgentTurnHelpers/dataAgentTurnHelpers";
import type { DashboardEditorAppState } from "@/views/DashboardApp/DashboardEditorStateManager/DashboardEditorStateManager";
import type { ChatModelRunResult } from "@assistant-ui/react";

type FailureRecoveryOptions = Readonly<{
  error: unknown;
  isGenerationStale: () => boolean;
  copy: ChatRuntimeCopy;
  runOfflineTurn: () => Promise<ChatModelRunResult>;
}>;

type HostedChatPostTurnOptions = Readonly<{
  adapterOptions: Readonly<CreateChatModelAdapterOptions>;
  workspaceId: Workspace.Id;
  hostedChatMessages: readonly ChatClientMessage.T[];
  pageContext: ChatPageContext.T;
  dashboardEditorState?: DashboardEditorAppState;
  turnId?: string;
  editorRoute?: { dashboardId?: string; epoch: number };
  abortSignal?: AbortSignal;
  allocateDashboardToken?: () => string;
  sessionKind: ChatSessionKind;
  consentAcks: readonly ConsentAck[];
  isGenerationStale: () => boolean;
  applyResponseIfCurrent: (
    response: ChatResponse.T,
    dashboardSnapshot?: DashboardSnapshot,
    onTurnApplied?: (retrySource: RetryContextSource) => void,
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
  turnId?: string;
  editorRoute?: { dashboardId?: string; epoch: number };
  abortSignal?: AbortSignal;
  isGenerationStale: () => boolean;
  finishIfCurrent: (result: ChatModelRunResult) => ChatModelRunResult;
};

type RecordFallbackRetryIfNeededOptions = {
  recorded: boolean;
  onTurnApplied?: (retrySource: RetryContextSource) => void;
  isGenerationStale: () => boolean;
  response: ChatResponse.T;
  applied: ChatModelRunResult;
};

function _recordFallbackRetryIfNeeded(
  options: RecordFallbackRetryIfNeededOptions,
): void {
  const { recorded, onTurnApplied, isGenerationStale, response, applied } =
    options;
  if (
    !recorded &&
    onTurnApplied &&
    !isGenerationStale() &&
    !response.dashboardRename &&
    !response.dashboardBlock &&
    !response.dashboardEditRejected &&
    (applied.content?.length ?? 0) > 0
  ) {
    onTurnApplied(response);
  }
}

/** Builds the response applicator guarded by generation staleness. */
export function createApplyResponseIfCurrent(
  options: Readonly<CreateApplyResponseIfCurrentOptions>,
): (
  response: ChatResponse.T,
  dashboardSnapshot?: DashboardSnapshot,
  onTurnApplied?: (retrySource: RetryContextSource) => void,
) => Promise<ChatModelRunResult> {
  const { adapterOptions, turnMessages, isGenerationStale } = options;
  return async (response, dashboardSnapshot, onTurnApplied) => {
    if (isGenerationStale()) {
      return { content: [] };
    }
    let recorded = false;
    const trackApplied = onTurnApplied
      ? (retrySource: RetryContextSource) => {
          recorded = true;
          onTurnApplied(retrySource);
        }
      : undefined;
    const applied = await applyChatModelTurnResponse({
      ...options,
      ...adapterOptions,
      response,
      apiMessages: turnMessages.localMessages,
      questionLabel: turnMessages.questionLabel,
      dashboardSnapshot,
      onTurnApplied: trackApplied,
    });
    _recordFallbackRetryIfNeeded({
      recorded,
      onTurnApplied,
      isGenerationStale,
      response,
      applied,
    });
    return options.finishIfCurrent(applied);
  };
}

/** Handles a failed hosted chat post, offering offline fallback when viable. */
export async function recoverFromChatFailure(
  options: FailureRecoveryOptions,
): Promise<ChatModelRunResult> {
  const { error, isGenerationStale, copy, runOfflineTurn } = options;
  if (isGenerationStale()) {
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
    });
    if (isGenerationStale()) {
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

/** Runs a data-agent turn with lazy loading and friendly failure recovery. */
export async function runHostedAgentTurn(
  options: Readonly<RunHostedAgentTurnOptions>,
): Promise<ChatModelRunResult> {
  try {
    const { runDataAgentTurn } =
      await import("@/components/ChatPanel/useAvandarChatRuntime/runDataAgentTurn/runDataAgentTurn");
    return options.finishIfCurrent(
      await runDataAgentTurn(options.dataAgentTurn, {
        pathname: options.pathname,
        chatPageContext: options.chatPageContext,
        dashboardEditorState: options.dashboardEditorState,
      }),
    );
  } catch (error) {
    try {
      return await recoverFromChatFailure({
        error,
        isGenerationStale: options.isGenerationStale,
        copy: options.copy,
        runOfflineTurn: options.runOfflineTurn,
      });
    } catch (recoveredError) {
      if (options.isGenerationStale()) {
        return { content: [] };
      }
      if (_isAbortError(recoveredError)) {
        throw recoveredError;
      }
      const text = isAgentAccessDenied(recoveredError)
        ? options.copy.agentAccessDenied
        : options.copy.agentUnavailable;
      return { content: [{ type: "text", text }] };
    }
  }
}

type RunOfflineModelTurnOptions = {
  adapterOptions: Readonly<CreateChatModelAdapterOptions>;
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
  if (adapterOptions.titleMaskRef && pageContext.app !== "data-explorer") {
    adapterOptions.titleMaskRef.current = _identityTitleMask;
  }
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
    copy: adapterOptions.copyRef.current,
    isGenerationStale: options.isGenerationStale,
    finishIfCurrent: options.finishIfCurrent,
    applyResponseIfCurrent: options.applyResponseIfCurrent,
  });
  return OfflineAnswerMessage.mark(result);
}

const VIEW_CHANGE_PREFIX = "[View changed:";

function _getLastHostedUserQuestion(
  messages: readonly ChatClientMessage.T[],
): string {
  return (
    [...messages].reverse().find((message) => {
      return (
        message.role === "user" &&
        !message.content.startsWith(VIEW_CHANGE_PREFIX)
      );
    })?.content ?? ""
  );
}

function _buildHostedChatPostContext(options: HostedChatPostTurnOptions) {
  const currentMessagesKey = chatMessagesKey(options.hostedChatMessages);
  const cachedTurn = options.adapterOptions.lastTurnRef.current;
  const retryContext =
    cachedTurn && cachedTurn.messagesKey === currentMessagesKey
      ? buildRetryContext(cachedTurn.response)
      : undefined;
  const basePageContext =
    options.sessionKind === "case-design"
      ? ChatPageContext.createCaseManagerViewContext()
      : options.pageContext;
  const dashboardId =
    basePageContext.app === "dashboards"
      ? basePageContext.dashboardId
      : undefined;
  const editorState = options.dashboardEditorState;
  const canSnapshot =
    Boolean(dashboardId) &&
    editorState?.activeDashboardId === dashboardId &&
    Boolean(editorState?.editorData);
  const dashboardSnapshot =
    canSnapshot && dashboardId && editorState?.editorData
      ? makeDashboardSnapshot({
          dashboardId,
          turnId: options.turnId ?? crypto.randomUUID(),
          data: editorState.editorData,
          question: _getLastHostedUserQuestion(options.hostedChatMessages),
          allocateToken: options.allocateDashboardToken,
        })
      : undefined;
  const hostedPageContext =
    dashboardSnapshot && dashboardId
      ? ChatPageContext.createDashboardsViewContext({
          dashboardId,
          dashboardInventory: dashboardSnapshot.inventory,
        })
      : basePageContext;
  return {
    currentMessagesKey,
    retryContext,
    hostedPageContext,
    dashboardSnapshot,
  };
}

function _buildHostedChatPostBody(params: {
  options: HostedChatPostTurnOptions;
  context: ReturnType<typeof _buildHostedChatPostContext>;
}) {
  const { options, context } = params;
  return {
    messages: [...options.hostedChatMessages],
    context: context.hostedPageContext,
    ...(options.consentAcks.length > 0
      ? { consentAcks: [...options.consentAcks] }
      : {}),
    ...(context.retryContext ? { retryContext: context.retryContext } : {}),
  };
}

/** Posts a turn to the hosted `chat/:workspaceId/messages` endpoint. */
export async function runHostedChatPostTurn(
  options: HostedChatPostTurnOptions,
): Promise<ChatModelRunResult> {
  const { adapterOptions } = options;
  const context = _buildHostedChatPostContext(options);
  try {
    if (adapterOptions.titleMaskRef) {
      adapterOptions.titleMaskRef.current = _identityTitleMask;
    }
    const response = await APIClient.post({
      route: "chat/:workspaceId/messages",
      pathParams: { workspaceId: options.workspaceId },
      body: _buildHostedChatPostBody({ options, context }),
    });
    if (options.isGenerationStale()) {
      return { content: [] };
    }
    return options.applyResponseIfCurrent(
      response,
      context.dashboardSnapshot,
      (retrySource) => {
        adapterOptions.lastTurnRef.current = {
          messagesKey: context.currentMessagesKey,
          response: retrySource,
        };
      },
    );
  } catch (error) {
    return recoverFromChatFailure({
      error,
      isGenerationStale: options.isGenerationStale,
      copy: adapterOptions.copyRef.current,
      runOfflineTurn: options.runOfflineTurn,
    });
  }
}
