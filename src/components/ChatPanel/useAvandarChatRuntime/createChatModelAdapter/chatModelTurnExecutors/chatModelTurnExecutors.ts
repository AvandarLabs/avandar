import { OfflineAnswerMessage } from "@/components/ChatPanel/OfflineAnswerMessage/OfflineAnswerMessage";
import { applyChatModelTurnResponse } from "@/components/ChatPanel/useAvandarChatRuntime/applyChatModelTurnResponse/applyChatModelTurnResponse";
import { emptyAbandonedResult } from "@/components/ChatPanel/useAvandarChatRuntime/createChatModelAdapter/emptyAbandonedResult";
import { runLocalChatTurn } from "@/components/ChatPanel/useAvandarChatRuntime/createChatModelAdapter/runLocalChatTurn";
import { isAgentAccessDenied } from "@/components/ChatPanel/useAvandarChatRuntime/isAgentAccessDenied";
import { isNetworkChatFailure } from "@/components/ChatPanel/useAvandarChatRuntime/isNetworkChatFailure";
import { offerOfflineChatFallback } from "@/components/ChatPanel/useAvandarChatRuntime/offerOfflineChatFallback";
import { resolveChatRuntimeMode } from "@/components/ChatPanel/useAvandarChatRuntime/resolveChatRuntimeMode/resolveChatRuntimeMode";
import { LocalChatModelStore } from "@/stores/LocalChatModelStore/LocalChatModelStore";
import type { ChatPageContext } from "$/models/chat/ChatPageContext/ChatPageContext";
import type { ChatResponse } from "$/models/chat/ChatResponse/ChatResponse";
import type { User } from "$/models/User/User";
import type { Workspace } from "$/models/Workspace/Workspace";
import type {
  ApplyResponseIfCurrent,
  DispatchTurnArgs,
} from "./chatModelTurnExecutors.types";
import type { ChatSessionKind } from "@/components/ChatPanel/ChatSessionIndex/ChatSessionIndex";
import type {
  ChatRuntimeCopy,
  RetryContextSource,
} from "@/components/ChatPanel/useAvandarChatRuntime/chatRuntimeTurnHelpers";
import type { CreateChatModelAdapterOptions } from "@/components/ChatPanel/useAvandarChatRuntime/createChatModelAdapter/createChatModelAdapter";
import type { TurnMessages } from "@/components/ChatPanel/useAvandarChatRuntime/createChatModelAdapter/prepareTurnMessages";
import type { DataAgentTurnOptions } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/dataAgentTurnHelpers/dataAgentTurnHelpers";
import type { DashboardEditRoute } from "@/views/DashboardApp/DashboardEditorStateManager/DashboardEditBridgeContext";
import type { DashboardEditorAppState } from "@/views/DashboardApp/DashboardEditorStateManager/DashboardEditorStateManager";
import type { ChatModelRunResult } from "@assistant-ui/react";

type FailureRecoveryOptions = Readonly<{
  error: unknown;
  signal: AbortSignal | undefined;
  isGenerationStale: () => boolean;
  copy: ChatRuntimeCopy;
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
  editorRoute?: DashboardEditRoute;
  abortSignal?: AbortSignal;
  isGenerationStale: () => boolean;
  finishIfCurrent: (result: ChatModelRunResult) => ChatModelRunResult;
};

type RecordFallbackRetryIfNeededOptions = {
  recorded: boolean;
  onTurnApplied?: (retrySource: RetryContextSource) => void;
  isAbandoned: () => boolean;
  response: ChatResponse.T;
  applied: ChatModelRunResult;
};

function _recordFallbackRetryIfNeeded(
  options: RecordFallbackRetryIfNeededOptions,
): void {
  const { recorded, onTurnApplied, isAbandoned, response, applied } = options;
  if (
    !recorded &&
    onTurnApplied &&
    !isAbandoned() &&
    !response.dashboardRename &&
    !response.dashboardBlock &&
    !response.dashboardEditRejected &&
    (applied.content?.length ?? 0) > 0
  ) {
    onTurnApplied(response);
  }
}

/** Assembles `DataAgentTurnOptions` for `createChatModelAdapter` dispatch. */
export function makeDataAgentTurnOptionsFromDispatch(
  args: DispatchTurnArgs,
): DataAgentTurnOptions {
  const { options, snapshot, turnMessages } = args;
  return {
    ownershipClaim: snapshot.ownershipClaim,
    apiMessages: turnMessages.apiMessages,
    gadgetContext: turnMessages.gadgetContext,
    workspaceId: snapshot.workspaceId,
    currentUser: snapshot.currentUser,
    chatGeneration: snapshot.generation,
    conversationScope: args.conversationScope,
    onQuestionSent: args.onQuestionSent,
    isStale: snapshot.isTurnAbandoned,
    abortSignal: snapshot.abortSignal,
    copy: { chartNotBuilt: options.copyRef.current.chartNotBuilt },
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
      bridge: options.dashboardEditBridge,
      route: snapshot.editorRoute,
    },
    turnId: snapshot.turnId,
    sessionId: snapshot.sessionId,
  };
}

/** Builds the response applicator, which skips abandoned turns. */
export function createApplyResponseIfCurrent(
  options: Readonly<CreateApplyResponseIfCurrentOptions>,
): ApplyResponseIfCurrent {
  const { adapterOptions, turnMessages, abortSignal } = options;
  const isAbandoned = (): boolean => {
    return (
      Boolean(abortSignal?.aborted) ||
      options.isGenerationStale() ||
      adapterOptions.workspaceIdRef.current !== options.workspaceId
    );
  };
  return async ({ response, dashboardSnapshot, onTurnApplied }) => {
    if (isAbandoned()) {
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
      signal: abortSignal,
      isGenerationStale: isAbandoned,
      onTurnApplied: trackApplied,
    });
    _recordFallbackRetryIfNeeded({
      recorded,
      onTurnApplied,
      isAbandoned,
      response,
      applied,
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
  dataAgentTurn: DataAgentTurnOptions;
  acquireOfflineOwnershipClaim?: () => DataAgentTurnOptions["ownershipClaim"];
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

/**
 * Runs the offline chat turn for `createChatModelAdapter`, chosen up front or
 * as a fallback, and marks its reply as an offline answer. A turn a newer one
 * overtook has no reply, so its empty result stays unmarked.
 */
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
    acquireOfflineOwnershipClaim: options.acquireOfflineOwnershipClaim,
    markOfflineTitleMask: () => {
      if (adapterOptions.titleMaskRef && pageContext.app !== "data-explorer") {
        adapterOptions.titleMaskRef.current = _identityTitleMask;
      }
    },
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
  const isAbandoned =
    Boolean(options.dataAgentTurn.abortSignal?.aborted) ||
    options.isGenerationStale();
  if (isAbandoned) {
    return emptyAbandonedResult(result);
  }
  return result.content?.length ? OfflineAnswerMessage.mark(result) : result;
}
