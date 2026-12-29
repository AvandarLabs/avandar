import { PLUGIN_AI_TOOLS } from "$/agent/dataAgent/pluginAiTools.gen";
import { createChatTurnProgressReporter } from "@/components/ChatPanel/ChatTurnProgress/createChatTurnProgressReporter/createChatTurnProgressReporter";
import {
  createApplyResponseIfCurrent,
  makeDataAgentTurnOptionsFromDispatch,
  runHostedAgentTurn,
  runHostedChatPostTurn,
  runOfflineModelTurn,
  type DispatchTurnArgs,
} from "@/components/ChatPanel/useAvandarChatRuntime/createChatModelAdapter/chatModelTurnExecutors";
import {
  prepareAndConsentTurn,
  resolveModeAndLogTurn,
} from "@/components/ChatPanel/useAvandarChatRuntime/createChatModelAdapter/chatModelTurnPreflight";
import {
  PendingHostedConsent,
  type PendingHostedConsentEntry,
} from "@/components/ChatPanel/useAvandarChatRuntime/PendingHostedConsent";
import { DataAgentFeature } from "@/lib/agent/dataAgent/browser/DataAgentFeature";
import type { PluginAiToolDeclaration } from "$/agent/dataAgent/pluginAiTools.types";
import type { ChatPageContext } from "$/models/chat/ChatPageContext/ChatPageContext";
import type { ChatResponse } from "$/models/chat/ChatResponse/ChatResponse";
import type { Gadget } from "$/models/gadgets/Gadget/Gadget";
import type { User } from "$/models/User/User";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { ChatPanelStateManager } from "@/components/ChatPanel/ChatPanelStateManager/ChatPanelStateManager";
import type { ChatSessionKind } from "@/components/ChatPanel/ChatSessionIndex/ChatSessionIndex";
import type { StoredChatThread } from "@/components/ChatPanel/ChatThreadStore/ChatThreadStore";
import type { ChatTurnProgressReporter } from "@/components/ChatPanel/ChatTurnProgress/createChatTurnProgressReporter/createChatTurnProgressReporter";
import type { ChatRuntimeCopy } from "@/components/ChatPanel/useAvandarChatRuntime/chatRuntimeTurnHelpers";
import type { ThreadMessages } from "@/components/ChatPanel/useAvandarChatRuntime/createChatModelAdapter/prepareTurnMessages";
import type { DataAgentTurnOptions } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/dataAgentTurnHelpers/dataAgentTurnHelpers";
import type { ActiveSessionSnapshot } from "@/components/ChatPanel/useAvandarChatRuntime/useChatRuntimeRefs";
import type { ActivePlugin } from "@/lib/plugins/getActivePluginsFromLoadablePlugins/getActivePluginsFromLoadablePlugins";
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
  response: ChatResponse.T;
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
  chatPanelDispatch: ReturnType<typeof ChatPanelStateManager.useDispatch>;
  /** The chat's context tray, read when a turn starts. */
  contextTrayRef: MutableRefObject<readonly Gadget.Ref[]>;
  /** The selected session's reply path, read when a turn starts. */
  sessionKindRef: MutableRefObject<ChatSessionKind>;
  /** The selected chat session, for the dashboard cards a turn reports. */
  activeSessionIdRef: MutableRefObject<string | undefined>;
  /** Current pending clarification ref, synced before run-end persistence. */
  pendingClarificationRef?: MutableRefObject<
    StoredChatThread["pendingClarification"]
  >;
  /** Active session snapshot ref, checked before syncing card state. */
  activeSessionSnapshotRef?: MutableRefObject<ActiveSessionSnapshot>;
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

/**
 * Mutable runtime refs captured at the start of one turn, and the turn's way
 * to report what it is doing.
 */
export type TurnContextSnapshot = {
  generation: number;
  isGenerationStale: () => boolean;
  isTurnAbandoned: () => boolean;
  finishIfCurrent: (result: ChatModelRunResult) => ChatModelRunResult;
  workspaceId: Workspace.Id;
  workspaceSlug: string;
  currentUser: User.T | undefined;
  currentPageContext: ChatPageContext.T;
  currentPathname: string;
  currentDashboardEditorState: DashboardEditorAppState;
  sessionKind: ChatSessionKind;
  sessionId: string | undefined;
  isAgentTurn: boolean;
  attachedRefs: readonly Gadget.Ref[];
  chatPanelDispatch: CreateChatModelAdapterOptions["chatPanelDispatch"];
  /** Absent when the runtime gives the reply no message id. */
  progress: ChatTurnProgressReporter | undefined;
};

type TurnChatPanelDispatchParams = {
  options: Readonly<CreateChatModelAdapterOptions>;
  isTurnAbandoned: () => boolean;
  workspaceId: Workspace.Id;
  userId: string | undefined;
  sessionId: string | undefined;
  assistantMessageId: string | undefined;
};

function _buildTurnChatPanelDispatch(
  params: Readonly<TurnChatPanelDispatchParams>,
): CreateChatModelAdapterOptions["chatPanelDispatch"] {
  const {
    options,
    isTurnAbandoned,
    workspaceId,
    userId,
    sessionId,
    assistantMessageId,
  } = params;
  return {
    ...options.chatPanelDispatch,
    setPendingClarification: (clarification) => {
      if (isTurnAbandoned()) {
        return;
      }
      const next =
        clarification && assistantMessageId
          ? { ...clarification, assistantMessageId }
          : clarification;
      const activeSnapshot = options.activeSessionSnapshotRef?.current;
      const isMatchingSession =
        activeSnapshot === undefined ||
        (activeSnapshot.workspaceId === workspaceId &&
          activeSnapshot.userId === userId &&
          activeSnapshot.sessionId === sessionId);
      if (isMatchingSession) {
        if (options.pendingClarificationRef) {
          options.pendingClarificationRef.current = next;
        }
        if (options.activeSessionSnapshotRef && activeSnapshot) {
          options.activeSessionSnapshotRef.current = {
            ...activeSnapshot,
            pendingClarification: next,
          };
        }
      }
      options.chatPanelDispatch.setPendingClarification(next);
    },
  };
}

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

function _captureTurnSnapshot(
  params: Readonly<{
    options: Readonly<CreateChatModelAdapterOptions>;
    abortSignal: AbortSignal;
    assistantMessageId: string | undefined;
  }>,
): TurnContextSnapshot {
  const { options, abortSignal, assistantMessageId } = params;
  const generation = options.chatGenerationRef.current;
  const isGenerationStale = (): boolean => {
    return options.chatGenerationRef.current !== generation;
  };
  const isTurnAbandoned = (): boolean => {
    return Boolean(abortSignal?.aborted) || isGenerationStale();
  };
  const sessionKind = options.sessionKindRef.current;
  const isAgentTurn = sessionKind === "data" && DataAgentFeature.isEnabled();
  const workspaceId = options.workspaceIdRef.current;
  const currentUser = options.userRef.current;
  const sessionId = options.activeSessionIdRef.current;
  return {
    generation,
    isGenerationStale,
    isTurnAbandoned,
    finishIfCurrent: (result) => {
      return isTurnAbandoned() ? { content: [] } : result;
    },
    workspaceId,
    workspaceSlug: options.workspaceRef.current.slug,
    currentUser,
    currentPageContext: options.pageContextRef.current,
    currentPathname: options.pathnameRef.current,
    currentDashboardEditorState: options.dashboardEditorStateRef.current,
    sessionKind,
    sessionId,
    isAgentTurn,
    attachedRefs: isAgentTurn ? options.contextTrayRef.current : [],
    chatPanelDispatch: _buildTurnChatPanelDispatch({
      options,
      isTurnAbandoned,
      workspaceId,
      userId: currentUser?.id,
      sessionId,
      assistantMessageId,
    }),
    progress:
      assistantMessageId === undefined
        ? undefined
        : createChatTurnProgressReporter({
            messageId: assistantMessageId,
            isAbandoned: isTurnAbandoned,
            signal: abortSignal,
          }),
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
      turnMessages,
      sessionKind: snapshot.sessionKind,
      pathname: snapshot.currentPathname,
      pageContext: snapshot.currentPageContext,
      dashboardEditorState: snapshot.currentDashboardEditorState,
      isGenerationStale: snapshot.isGenerationStale,
      finishIfCurrent: snapshot.finishIfCurrent,
      applyResponseIfCurrent,
    });
  };
}

async function _dispatchTurnByMode(
  args: DispatchTurnArgs,
): Promise<ChatModelRunResult> {
  const { options, snapshot, turnMessages } = args;
  const applyResponseIfCurrent = createApplyResponseIfCurrent({
    ...snapshot,
    adapterOptions: options,
    turnMessages,
    abortSignal: args.abortSignal,
  });
  const dataAgentTurn = makeDataAgentTurnOptionsFromDispatch(args);
  const runOfflineTurn = _createOfflineTurnRunner({
    turnArgs: args,
    dataAgentTurn,
    applyResponseIfCurrent,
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
      isGenerationStale: snapshot.isGenerationStale,
      finishIfCurrent: snapshot.finishIfCurrent,
      copy: options.copyRef.current,
      runOfflineTurn,
    });
  }
  return runHostedChatPostTurn({
    adapterOptions: options,
    abortSignal: args.abortSignal,
    workspaceId: snapshot.workspaceId,
    hostedChatMessages: turnMessages.hostedChatMessages,
    pageContext: snapshot.currentPageContext,
    sessionKind: snapshot.sessionKind,
    consentAcks: args.consumeConsentAcks(),
    isGenerationStale: snapshot.isGenerationStale,
    applyResponseIfCurrent,
    runOfflineTurn,
    progress: snapshot.progress,
  });
}

type RunChatModelTurnParams = {
  options: Readonly<CreateChatModelAdapterOptions>;
  messages: ThreadMessages;
  abortSignal: AbortSignal;
  assistantMessageId: string | undefined;
  userMessageId: string | undefined;
  getPluginAiTools: () => readonly PluginAiToolDeclaration[];
  conversationScope: object;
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
      analyticsApp,
      isLocalMode,
      abortSignal: turn.abortSignal,
      conversationScope: turn.conversationScope,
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

async function _runChatModelTurn(
  params: RunChatModelTurnParams,
): Promise<ChatModelRunResult> {
  const snapshot = _captureTurnSnapshot(params);
  if (snapshot.isTurnAbandoned()) {
    snapshot.progress?.finish();
    return { content: [] };
  }
  if (params.options.titleMaskRef) {
    params.options.titleMaskRef.current = undefined;
  }
  const tracker = _startTurnTracker({ turn: params, snapshot });
  try {
    const consent = await prepareAndConsentTurn({
      ...snapshot,
      ...params,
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
  } finally {
    snapshot.progress?.finish();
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
  const conversationScope = {};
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
        conversationScope,
        pendingHostedConsent:
          options.pendingHostedConsentRef?.current ?? fallbackPending,
      });
    },
  };
}
