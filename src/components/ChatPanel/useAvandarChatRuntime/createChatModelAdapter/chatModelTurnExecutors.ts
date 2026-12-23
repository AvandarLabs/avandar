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
import { LocalChatModelStore } from "@/stores/LocalChatModelStore/LocalChatModelStore";
import type { ChatClientMessage } from "$/models/chat/ChatClientMessage/ChatClientMessage";
import type { ChatResponse } from "$/models/chat/ChatResponse/ChatResponse";
import type { User } from "$/models/User/User";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { ConsentAck } from "$/types/chat.types";
import type { ChatSessionKind } from "@/components/ChatPanel/ChatSessionIndex/ChatSessionIndex";
import type { ChatRuntimeCopy } from "@/components/ChatPanel/useAvandarChatRuntime/chatRuntimeTurnHelpers";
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
  isGenerationStale: () => boolean;
  finishIfCurrent: (result: ChatModelRunResult) => ChatModelRunResult;
};

/** Builds the response applicator guarded by generation and workspace. */
export function createApplyResponseIfCurrent(
  options: Readonly<CreateApplyResponseIfCurrentOptions>,
): (response: ChatResponse.T) => Promise<ChatModelRunResult> {
  const { adapterOptions, turnMessages } = options;
  const isStale = (): boolean => {
    return (
      options.isGenerationStale() ||
      adapterOptions.workspaceIdRef.current !== options.workspaceId
    );
  };
  return async (response) => {
    if (isStale()) {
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
      isGenerationStale: isStale,
      copyRef: adapterOptions.copyRef,
      parseSqlRef: adapterOptions.parseSqlRef,
      dashboardEditorStateRef: adapterOptions.dashboardEditorStateRef,
      dataExplorerDispatch: adapterOptions.dataExplorerDispatch,
      dashboardEditorDispatch: adapterOptions.dashboardEditorDispatch,
      chatPanelDispatch: adapterOptions.chatPanelDispatch,
    });
    return isStale() ? { content: [] } : options.finishIfCurrent(applied);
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
  return { currentMessagesKey, retryContext, hostedPageContext };
}

/** Posts a turn to the hosted `chat/:workspaceId/messages` endpoint. */
export async function runHostedChatPostTurn(
  options: HostedChatPostTurnOptions,
): Promise<ChatModelRunResult> {
  const { adapterOptions } = options;
  const { currentMessagesKey, retryContext, hostedPageContext } =
    _buildHostedChatPostContext(options);
  try {
    if (adapterOptions.titleMaskRef) {
      adapterOptions.titleMaskRef.current = _identityTitleMask;
    }
    const supportsDashboardMaps =
      options.sessionKind !== "case-design" && !isDesktop();
    const response = await APIClient.post({
      route: "chat/:workspaceId/messages",
      pathParams: { workspaceId: options.workspaceId },
      body: {
        messages: [...options.hostedChatMessages],
        context: hostedPageContext,
        ...(supportsDashboardMaps ? { supportsDashboardMaps: true } : {}),
        ...(options.consentAcks.length > 0
          ? { consentAcks: [...options.consentAcks] }
          : {}),
        ...(retryContext ? { retryContext } : {}),
      },
    });
    if (options.isGenerationStale()) {
      return { content: [] };
    }
    adapterOptions.lastTurnRef.current = {
      messagesKey: currentMessagesKey,
      response,
    };
    return options.applyResponseIfCurrent(response);
  } catch (error) {
    return recoverFromChatFailure({
      error,
      isGenerationStale: options.isGenerationStale,
      copy: adapterOptions.copyRef.current,
      runOfflineTurn: options.runOfflineTurn,
    });
  }
}
