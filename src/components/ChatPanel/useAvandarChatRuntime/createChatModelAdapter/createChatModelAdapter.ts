import { PLUGIN_AI_TOOLS } from "$/agent/dataAgent/pluginAiTools.gen";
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
import { loadConversationCopy } from "@/components/ChatPanel/useAvandarChatRuntime/loadConversationCopy/loadConversationCopy";
import {
  PendingHostedConsent,
  type PendingHostedConsentEntry,
} from "@/components/ChatPanel/useAvandarChatRuntime/PendingHostedConsent";
import { DataAgentFeature } from "@/lib/agent/dataAgent/browser/DataAgentFeature";
import { runUntilAborted } from "@/lib/utils/runUntilAborted";
import type { PluginAiToolDeclaration } from "$/agent/dataAgent/pluginAiTools.types";
import type { ChatPageContext } from "$/models/chat/ChatPageContext/ChatPageContext";
import type { ChatResponse } from "$/models/chat/ChatResponse/ChatResponse";
import type { Gadget } from "$/models/gadgets/Gadget/Gadget";
import type { User } from "$/models/User/User";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { ChatPanelStateManager } from "@/components/ChatPanel/ChatPanelStateManager/ChatPanelStateManager";
import type { ChatSessionKind } from "@/components/ChatPanel/ChatSessionIndex/ChatSessionIndex";
import type { ChatRuntimeCopy } from "@/components/ChatPanel/useAvandarChatRuntime/chatRuntimeTurnHelpers";
import type { ThreadMessages } from "@/components/ChatPanel/useAvandarChatRuntime/createChatModelAdapter/prepareTurnMessages";
import type { DataAgentTurnOptions } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/dataAgentTurnHelpers/dataAgentTurnHelpers";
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

/** Snapshot of mutable runtime refs captured at the start of one turn. */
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

function _captureTurnSnapshot(
  params: Readonly<{
    options: Readonly<CreateChatModelAdapterOptions>;
    abortSignal: AbortSignal;
  }>,
): TurnContextSnapshot {
  const { options, abortSignal } = params;
  const generation = options.chatGenerationRef.current;
  const isGenerationStale = (): boolean => {
    return options.chatGenerationRef.current !== generation;
  };
  const isTurnAbandoned = (): boolean => {
    return Boolean(abortSignal?.aborted) || isGenerationStale();
  };
  const sessionKind = options.sessionKindRef.current;
  const isAgentTurn = sessionKind === "data" && DataAgentFeature.isEnabled();
  return {
    generation,
    isGenerationStale,
    isTurnAbandoned,
    finishIfCurrent: (result) => {
      return isTurnAbandoned() ? { content: [] } : result;
    },
    workspaceId: options.workspaceIdRef.current,
    workspaceSlug: options.workspaceRef.current.slug,
    currentUser: options.userRef.current,
    currentPageContext: options.pageContextRef.current,
    currentPathname: options.pathnameRef.current,
    currentDashboardEditorState: options.dashboardEditorStateRef.current,
    sessionKind,
    sessionId: options.activeSessionIdRef.current,
    isAgentTurn,
    attachedRefs: isAgentTurn ? options.contextTrayRef.current : [],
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
      copy: params.turnArgs.copy,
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
      copy: args.copy,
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
    copy: ChatRuntimeCopy;
  }>,
): Promise<{ result: ChatModelRunResult; isLocalMode: boolean }> {
  const { turn, snapshot, consent, copy } = params;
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
      copy,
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
    return { content: [] };
  }
  if (params.options.titleMaskRef) {
    params.options.titleMaskRef.current = undefined;
  }
  const tracker = _startTurnTracker({ turn: params, snapshot });
  try {
    const copy = await runUntilAborted({
      signal: params.abortSignal,
      operation: () => {
        return loadConversationCopy({
          appCopy: params.options.copyRef.current,
          messages: params.messages,
        });
      },
    });
    if (snapshot.isTurnAbandoned()) {
      return tracker.wrap({ content: [] });
    }
    const consent = await prepareAndConsentTurn({
      ...snapshot,
      ...params,
      pendingScope: tracker.scope,
      messageNotSentText: copy.messageNotSent,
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
      copy,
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
