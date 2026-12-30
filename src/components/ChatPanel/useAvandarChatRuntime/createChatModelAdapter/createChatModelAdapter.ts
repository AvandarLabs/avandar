import { PLUGIN_AI_TOOLS } from "$/agent/dataAgent/pluginAiTools.gen";
import {
  captureChatTurnSnapshot,
  type TurnContextSnapshot,
} from "@/components/ChatPanel/useAvandarChatRuntime/createChatModelAdapter/captureChatTurnSnapshot";
import {
  createApplyResponseIfCurrent,
  makeDataAgentTurnOptionsFromDispatch,
  runHostedAgentTurn,
  runOfflineModelTurn,
} from "@/components/ChatPanel/useAvandarChatRuntime/createChatModelAdapter/chatModelTurnExecutors/chatModelTurnExecutors";
import { runHostedChatPostTurn } from "@/components/ChatPanel/useAvandarChatRuntime/createChatModelAdapter/chatModelTurnExecutors/runHostedChatPostTurn";
import {
  prepareAndConsentTurn,
  resolveModeAndLogTurn,
} from "@/components/ChatPanel/useAvandarChatRuntime/createChatModelAdapter/chatModelTurnPreflight";
import {
  excludeCanceledExchanges,
  type ThreadMessages,
} from "@/components/ChatPanel/useAvandarChatRuntime/createChatModelAdapter/prepareTurnMessages";
import { createDashboardTokenAllocator } from "@/components/ChatPanel/useAvandarChatRuntime/dashboardBlocks/dashboardSnapshotHelpers/dashboardSnapshotHelpers";
import {
  PendingHostedConsent,
  type PendingHostedConsentEntry,
} from "@/components/ChatPanel/useAvandarChatRuntime/PendingHostedConsent";
import type { PluginAiToolDeclaration } from "$/agent/dataAgent/pluginAiTools.types";
import type { ChatPageContext } from "$/models/chat/ChatPageContext/ChatPageContext";
import type { ChatResponse } from "$/models/chat/ChatResponse/ChatResponse";
import type { Gadget } from "$/models/gadgets/Gadget/Gadget";
import type { User } from "$/models/User/User";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { ChatPanelStateManager } from "@/components/ChatPanel/ChatPanelStateManager/ChatPanelStateManager";
import type { ChatSessionKind } from "@/components/ChatPanel/ChatSessionIndex/ChatSessionIndex";
import type {
  ChatRuntimeCopy,
  RetryContextSource,
} from "@/components/ChatPanel/useAvandarChatRuntime/chatRuntimeTurnHelpers";
import type { DispatchTurnArgs } from "@/components/ChatPanel/useAvandarChatRuntime/createChatModelAdapter/chatModelTurnExecutors/chatModelTurnExecutors.types";
import type { DataAgentTurnOptions } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/dataAgentTurnHelpers/dataAgentTurnHelpers";
import type { ActivePlugin } from "@/lib/plugins/getActivePluginsFromLoadablePlugins/getActivePluginsFromLoadablePlugins";
import type { DashboardEditBridge } from "@/views/DashboardApp/DashboardEditorStateManager/DashboardEditBridgeContext";
import type {
  DashboardEditorAppState,
  DashboardEditorStateManager,
} from "@/views/DashboardApp/DashboardEditorStateManager/DashboardEditorStateManager";
import type { DataExplorerStateManager } from "@/views/DataExplorerApp/DataExplorerStateManager/DataExplorerStateManager";
import type { useSqlToStructuredQuery } from "@/views/DataExplorerApp/QueryForm/useSqlToStructuredQuery";
import type { ChatModelAdapter, ChatModelRunResult } from "@assistant-ui/react";
import type { MutableRefObject } from "react";

type LastCompletedTurn = {
  messagesKey: string;
  response: RetryContextSource;
};

/** Refs and dispatches the chat model adapter reads on each turn. */
export type CreateChatModelAdapterOptions = {
  chatGenerationRef: MutableRefObject<number>;
  lastTurnRef: MutableRefObject<LastCompletedTurn | undefined>;
  pageContextRef: MutableRefObject<ChatPageContext.T>;
  userRef: MutableRefObject<User.T | undefined>;
  workspaceIdRef: MutableRefObject<Workspace.Id>;
  workspaceRef: MutableRefObject<Workspace.T>;
  pathnameRef: MutableRefObject<string>;
  dashboardEditorStateRef: MutableRefObject<DashboardEditorAppState>;
  parseSqlRef: MutableRefObject<
    ReturnType<typeof useSqlToStructuredQuery>["parseSql"]
  >;
  copyRef: MutableRefObject<ChatRuntimeCopy>;
  dataExplorerDispatch: ReturnType<typeof DataExplorerStateManager.useDispatch>;
  dashboardEditorDispatch: ReturnType<
    typeof DashboardEditorStateManager.useDispatch
  >;
  dashboardEditBridge?: DashboardEditBridge;
  chatPanelDispatch: ReturnType<typeof ChatPanelStateManager.useDispatch>;
  /** The chat's context tray, read when a turn starts. */
  contextTrayRef: MutableRefObject<readonly Gadget.Ref[]>;
  /** The selected session's reply path, read when a turn starts. */
  sessionKindRef: MutableRefObject<ChatSessionKind>;
  /** The selected chat session, for the dashboard cards a turn reports. */
  activeSessionIdRef: MutableRefObject<string | undefined>;
  /** The hosted agent turn's mask, retained until its reply is persisted. */
  titleMaskRef?: MutableRefObject<((text: string) => string) | undefined>;
  /** Pending hosted consent decisions shared with session persistence. */
  pendingHostedConsentRef?: MutableRefObject<
    Map<string, PendingHostedConsentEntry>
  >;
  /**
   * The plugins active in the workspace, from `ActivePluginsContext`. Read
   * each time the agent starts answering, so its plugin AI tools follow
   * installs during a conversation. Omitted: the agent gets no plugin tools.
   */
  activePluginsRef?: MutableRefObject<readonly ActivePlugin[]>;
};

function _buildPluginAiToolsGetter(
  activePluginsRef: MutableRefObject<readonly ActivePlugin[]> | undefined,
): () => readonly PluginAiToolDeclaration[] {
  return () => {
    const activePluginIds = new Set(
      (activePluginsRef?.current ?? []).map((plugin) => {
        return plugin.entry.id;
      }),
    );
    return PLUGIN_AI_TOOLS.filter((tool) => {
      return activePluginIds.has(tool.pluginId);
    });
  };
}

function _createOfflineTurnRunner(params: {
  turnArgs: DispatchTurnArgs;
  dataAgentTurn: DataAgentTurnOptions;
  applyResponseIfCurrent: (
    response: ChatResponse.T,
  ) => Promise<ChatModelRunResult>;
}): () => Promise<ChatModelRunResult> {
  const { dataAgentTurn, applyResponseIfCurrent } = params;
  const { options, snapshot, turnMessages } = params.turnArgs;
  return () => {
    return runOfflineModelTurn({
      adapterOptions: options,
      dataAgentTurn,
      acquireOfflineOwnershipClaim: snapshot.acquireOfflineOwnershipClaim,
      turnMessages,
      sessionKind: snapshot.sessionKind,
      pathname: snapshot.currentPathname,
      pageContext: snapshot.currentPageContext,
      dashboardEditorState: snapshot.currentDashboardEditorState,
      isGenerationStale: snapshot.isTurnAbandoned,
      finishIfCurrent: snapshot.finishIfCurrent,
      applyResponseIfCurrent,
    });
  };
}

function _runHostedPostForDispatch(params: {
  args: DispatchTurnArgs;
  applyResponseIfCurrent: ReturnType<typeof createApplyResponseIfCurrent>;
  runOfflineTurn: () => Promise<ChatModelRunResult>;
}): Promise<ChatModelRunResult> {
  const { options, snapshot, turnMessages } = params.args;
  return runHostedChatPostTurn({
    adapterOptions: options,
    workspaceId: snapshot.workspaceId,
    hostedChatMessages: turnMessages.hostedChatMessages,
    pageContext: snapshot.currentPageContext,
    dashboardEditorState: snapshot.currentDashboardEditorState,
    turnId: snapshot.turnId,
    editorRoute: snapshot.editorRoute,
    abortSignal: snapshot.abortSignal,
    allocateDashboardToken: params.args.allocateDashboardToken,
    sessionKind: snapshot.sessionKind,
    consentAcks: params.args.consumeConsentAcks(),
    isGenerationStale: snapshot.isTurnAbandoned,
    applyResponseIfCurrent: params.applyResponseIfCurrent,
    runOfflineTurn: params.runOfflineTurn,
  });
}

async function _dispatchTurnByMode(
  args: DispatchTurnArgs,
): Promise<ChatModelRunResult> {
  const { options, snapshot, turnMessages } = args;
  const applyResponseIfCurrent = createApplyResponseIfCurrent({
    ...snapshot,
    adapterOptions: options,
    turnMessages,
    isGenerationStale: snapshot.isTurnAbandoned,
  });
  const dataAgentTurn = makeDataAgentTurnOptionsFromDispatch(args);
  const isAgentReply = args.isLocalMode
    ? snapshot.sessionKind === "data"
    : snapshot.isAgentTurn;
  if (!isAgentReply) {
    args.onQuestionSent();
  }
  const runOfflineTurn = _createOfflineTurnRunner({
    turnArgs: args,
    dataAgentTurn,
    applyResponseIfCurrent: (response) => {
      return applyResponseIfCurrent({ response });
    },
  });
  if (args.isLocalMode) {
    return runOfflineTurn();
  }
  if (snapshot.isAgentTurn) {
    return runHostedAgentTurn({
      dataAgentTurn,
      pathname: snapshot.currentPathname,
      chatPageContext: snapshot.currentPageContext,
      dashboardEditorState: snapshot.currentDashboardEditorState,
      isGenerationStale: snapshot.isTurnAbandoned,
      finishIfCurrent: snapshot.finishIfCurrent,
      copy: options.copyRef.current,
      runOfflineTurn,
    });
  }
  return _runHostedPostForDispatch({
    args,
    applyResponseIfCurrent,
    runOfflineTurn,
  });
}

type RunChatModelTurnParams = {
  options: Readonly<CreateChatModelAdapterOptions>;
  messages: ThreadMessages;
  abortSignal: AbortSignal;
  assistantMessageId: string | undefined;
  userMessageId: string | undefined;
  getPluginAiTools: () => readonly PluginAiToolDeclaration[];
  allocateDashboardToken: () => string;
  conversationScope: object;
  /** IDs of this chat's user messages that no model has received yet. */
  unsentQuestionIds: Set<string>;
  pendingHostedConsent: Map<string, PendingHostedConsentEntry>;
};

type ApprovedTurnOutcome = Extract<
  Awaited<ReturnType<typeof prepareAndConsentTurn>>,
  { status: "ok" }
>;

async function _dispatchConsentedTurn(
  params: Readonly<{
    turn: RunChatModelTurnParams;
    snapshot: TurnContextSnapshot;
    consent: ApprovedTurnOutcome;
  }>,
): Promise<{ result: ChatModelRunResult; isLocalMode: boolean }> {
  const { turn, snapshot, consent } = params;
  const { isLocalMode, analyticsApp } = resolveModeAndLogTurn({
    workspaceId: snapshot.workspaceId,
    pageContext: snapshot.currentPageContext,
    isAgentTurn: snapshot.isAgentTurn,
    attachedCount: snapshot.attachedRefs.length,
    mentionCount: consent.turnMessages.mentionCount,
    lastUserMessage: consent.lastUserMessage,
  });
  try {
    const result = await _dispatchTurnByMode({
      options: turn.options,
      snapshot,
      turnMessages: consent.turnMessages,
      consumeConsentAcks: consent.consumeConsentAcks,
      getPluginAiTools: turn.getPluginAiTools,
      allocateDashboardToken: turn.allocateDashboardToken,
      analyticsApp,
      isLocalMode,
      conversationScope: turn.conversationScope,
      onQuestionSent: () => {
        if (turn.userMessageId !== undefined) {
          turn.unsentQuestionIds.delete(turn.userMessageId);
        }
      },
    });
    return { result, isLocalMode };
  } catch (error) {
    if (snapshot.isTurnAbandoned()) {
      return { result: { content: [] }, isLocalMode };
    }
    throw error;
  }
}

function _startTurnTracker(
  params: Readonly<{
    turn: RunChatModelTurnParams;
    snapshot: TurnContextSnapshot;
  }>,
) {
  const { turn, snapshot } = params;
  const tracker = PendingHostedConsent.createTurnTracker({
    pending: turn.pendingHostedConsent,
    scope: {
      workspaceId: snapshot.workspaceId,
      userId: snapshot.currentUser?.id,
      sessionId: snapshot.sessionId,
      generation: snapshot.generation,
    },
    assistantMessageId: turn.assistantMessageId,
    userMessageId: turn.userMessageId,
    isGenerationStale: snapshot.isGenerationStale,
    isTurnAbandoned: snapshot.isTurnAbandoned,
  });
  PendingHostedConsent.prune({
    pending: turn.pendingHostedConsent,
    messages: turn.messages,
    scope: tracker.scope,
  });
  return tracker;
}

/**
 * Clears the last turn's title mask and returns the thread this turn sends to
 * a model. Records the turn's own question as unsent, so a newer turn that
 * overtakes this one early still sends it.
 */
function _startTurnMessages(
  turn: Readonly<RunChatModelTurnParams>,
): ThreadMessages {
  const { titleMaskRef } = turn.options;
  if (titleMaskRef) {
    titleMaskRef.current = undefined;
  }
  const messages = excludeCanceledExchanges(turn);
  if (turn.userMessageId !== undefined) {
    turn.unsentQuestionIds.add(turn.userMessageId);
  }
  return messages;
}

async function _runChatModelTurn(
  params: RunChatModelTurnParams,
): Promise<ChatModelRunResult> {
  const snapshot = captureChatTurnSnapshot({
    adapterOptions: params.options,
    abortSignal: params.abortSignal,
  });
  if (snapshot.isTurnAbandoned()) {
    return { content: [] };
  }
  const messages = _startTurnMessages(params);
  const tracker = _startTurnTracker({ turn: params, snapshot });
  try {
    const consent = await prepareAndConsentTurn({
      ...snapshot,
      ...params,
      messages,
      pendingScope: tracker.scope,
      messageNotSentText: params.options.copyRef.current.messageNotSent,
      onHostedDecision: tracker.record,
    });
    if (snapshot.isTurnAbandoned() || consent.status === "stop") {
      return tracker.wrap(
        consent.status === "stop" && !snapshot.isTurnAbandoned()
          ? consent.result
          : { content: [] },
      );
    }
    const dispatched = await _dispatchConsentedTurn({
      turn: params,
      snapshot,
      consent,
    });
    if (dispatched.isLocalMode) {
      tracker.clear();
    }
    return tracker.wrap(snapshot.finishIfCurrent(dispatched.result));
  } catch (error) {
    if (snapshot.isTurnAbandoned()) {
      return tracker.wrap({ content: [] });
    }
    throw error;
  }
}

/**
 * Builds the Assistant UI model adapter that posts each turn and applies
 * SQL, dashboard blocks, and clarifications to the live page.
 */
export function createChatModelAdapter(
  options: Readonly<CreateChatModelAdapterOptions>,
): ChatModelAdapter {
  const getPluginAiTools = _buildPluginAiToolsGetter(options.activePluginsRef);
  const allocateDashboardToken = createDashboardTokenAllocator();
  const conversationScope = {};
  const unsentQuestionIds = new Set<string>();
  const fallbackPending = new Map<string, PendingHostedConsentEntry>();
  return {
    run: async ({
      messages,
      abortSignal,
      unstable_assistantMessageId,
      unstable_parentId,
    }): Promise<ChatModelRunResult> => {
      return _runChatModelTurn({
        options,
        messages,
        abortSignal,
        assistantMessageId: unstable_assistantMessageId,
        userMessageId: unstable_parentId ?? undefined,
        getPluginAiTools,
        allocateDashboardToken,
        conversationScope,
        unsentQuestionIds,
        pendingHostedConsent:
          options.pendingHostedConsentRef?.current ?? fallbackPending,
      });
    },
  };
}
