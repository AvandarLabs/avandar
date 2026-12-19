import { propEq } from "@avandar/utils";
import { PLUGIN_AI_TOOLS } from "$/agent/dataAgent/pluginAiTools.gen";
import {
  createApplyResponseIfCurrent,
  runHostedAgentTurn,
  runHostedChatPostTurn,
  runOfflineModelTurn,
} from "@/components/ChatPanel/useAvandarChatRuntime/createChatModelAdapter/chatModelTurnExecutors";
import {
  checkUserMessageConsent,
  preparePendingConsentAcks,
  resolveModeAndLogTurn,
} from "@/components/ChatPanel/useAvandarChatRuntime/createChatModelAdapter/chatModelTurnPreflight";
import {
  prepareTurnMessages,
  type ThreadMessages,
  type TurnMessages,
} from "@/components/ChatPanel/useAvandarChatRuntime/createChatModelAdapter/prepareTurnMessages";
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
import type { ChatAnalyticsPayloads } from "@/components/ChatPanel/useAvandarChatRuntime/ChatAnalyticsPayloads/ChatAnalyticsPayloads";
import type { ChatRuntimeCopy } from "@/components/ChatPanel/useAvandarChatRuntime/chatRuntimeTurnHelpers";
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
  /**
   * The plugins active in the workspace, from `ActivePluginsContext`. Read
   * each time the agent starts answering, so its plugin AI tools follow
   * installs during a conversation. Omitted: the agent gets no plugin tools.
   */
  activePluginsRef?: MutableRefObject<readonly ActivePlugin[]>;
};

type TurnContextSnapshot = {
  generation: number;
  isGenerationStale: () => boolean;
  finishIfCurrent: (result: ChatModelRunResult) => ChatModelRunResult;
  workspaceId: Workspace.Id;
  currentUser: User.T | undefined;
  currentPageContext: ChatPageContext.T;
  currentPathname: string;
  currentDashboardEditorState: DashboardEditorAppState;
  sessionKind: ChatSessionKind;
  isAgentTurn: boolean;
  attachedRefs: readonly Gadget.Ref[];
};

type DispatchTurnArgs = Readonly<{
  options: Readonly<CreateChatModelAdapterOptions>;
  snapshot: TurnContextSnapshot;
  turnMessages: TurnMessages;
  consumeConsentAcks: Awaited<ReturnType<typeof preparePendingConsentAcks>>;
  getPluginAiTools: () => readonly PluginAiToolDeclaration[];
  analyticsApp: ReturnType<typeof ChatAnalyticsPayloads.toAnalyticsApp>;
  isLocalMode: boolean;
  abortSignal: AbortSignal;
}>;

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
  options: Readonly<CreateChatModelAdapterOptions>,
): TurnContextSnapshot {
  const generation = options.chatGenerationRef.current;
  const isGenerationStale = (): boolean => {
    return options.chatGenerationRef.current !== generation;
  };
  const sessionKind = options.sessionKindRef.current;
  const isAgentTurn = sessionKind === "data" && DataAgentFeature.isEnabled();
  return {
    generation,
    isGenerationStale,
    finishIfCurrent: (result) => {
      return isGenerationStale() ? { content: [] } : result;
    },
    workspaceId: options.workspaceIdRef.current,
    currentUser: options.userRef.current,
    currentPageContext: options.pageContextRef.current,
    currentPathname: options.pathnameRef.current,
    currentDashboardEditorState: options.dashboardEditorStateRef.current,
    sessionKind,
    isAgentTurn,
    attachedRefs: isAgentTurn ? options.contextTrayRef.current : [],
  };
}

function _buildDataAgentTurnOptions(
  args: DispatchTurnArgs,
): DataAgentTurnOptions {
  const { options, snapshot, turnMessages } = args;
  return {
    apiMessages: turnMessages.apiMessages,
    gadgetContext: turnMessages.gadgetContext,
    workspaceId: snapshot.workspaceId,
    currentUser: snapshot.currentUser,
    chatGeneration: snapshot.generation,
    isStale: snapshot.isGenerationStale,
    abortSignal: args.abortSignal,
    copy: { chartNotBuilt: options.copyRef.current.chartNotBuilt },
    titleMaskRef: options.titleMaskRef,
    parseSqlRef: options.parseSqlRef,
    dataExplorerDispatch: options.dataExplorerDispatch,
    chatPanelDispatch: options.chatPanelDispatch,
    getPluginAiTools: args.getPluginAiTools,
    workspaceSlug: options.workspaceRef.current.slug,
    analyticsApp: args.analyticsApp,
    dashboardEditor: {
      activeDashboardId: snapshot.currentDashboardEditorState.activeDashboardId,
      dispatch: options.dashboardEditorDispatch,
      getState: () => {
        return options.dashboardEditorStateRef.current;
      },
    },
    sessionId: options.activeSessionIdRef.current,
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
  });
  const dataAgentTurn = _buildDataAgentTurnOptions(args);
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
  });
}

async function _prepareTurnConsent(params: {
  options: Readonly<CreateChatModelAdapterOptions>;
  snapshot: TurnContextSnapshot;
  turnMessages: TurnMessages;
  abortSignal: AbortSignal;
}): Promise<
  | {
      status: "ok";
      lastUserMessage: TurnMessages["localMessages"][number] | undefined;
      consumeConsentAcks: Awaited<ReturnType<typeof preparePendingConsentAcks>>;
    }
  | { status: "stop"; result: ChatModelRunResult }
> {
  const { options, snapshot, turnMessages, abortSignal } = params;
  if (abortSignal?.aborted || snapshot.isGenerationStale()) {
    return { status: "stop", result: { content: [] } };
  }
  const consentMessages = snapshot.isAgentTurn
    ? turnMessages.localMessages
    : turnMessages.hostedChatMessages;
  const lastUserMessage = [...consentMessages]
    .reverse()
    .find(propEq("role", "user"));
  const consentCheck = await checkUserMessageConsent({
    lastUserMessage,
    currentUser: snapshot.currentUser,
    workspaceId: snapshot.workspaceId,
    isGenerationStale: snapshot.isGenerationStale,
    messageNotSentText: options.copyRef.current.messageNotSent,
    signal: abortSignal,
  });
  if (consentCheck.status === "stop") {
    return consentCheck;
  }
  if (abortSignal?.aborted) {
    return { status: "stop", result: { content: [] } };
  }
  const consumeConsentAcks = await preparePendingConsentAcks(consentMessages);
  if (abortSignal?.aborted || snapshot.isGenerationStale()) {
    return { status: "stop", result: { content: [] } };
  }
  return { status: "ok", lastUserMessage, consumeConsentAcks };
}

async function _prepareChatModelTurn(
  params: Readonly<{
    options: Readonly<CreateChatModelAdapterOptions>;
    snapshot: TurnContextSnapshot;
    messages: ThreadMessages;
    abortSignal: AbortSignal;
  }>,
) {
  const { options, snapshot, messages, abortSignal } = params;
  return runUntilAborted({
    signal: abortSignal,
    operation: async () => {
      const turnMessages = await prepareTurnMessages({
        messages,
        attachedRefs: snapshot.attachedRefs,
        workspaceId: snapshot.workspaceId,
        isAgentTurn: snapshot.isAgentTurn,
      });
      const consent = await _prepareTurnConsent({
        options,
        snapshot,
        turnMessages,
        abortSignal,
      });
      return { turnMessages, consent };
    },
  });
}

async function _runChatModelTurn(params: {
  options: Readonly<CreateChatModelAdapterOptions>;
  messages: ThreadMessages;
  abortSignal: AbortSignal;
  getPluginAiTools: () => readonly PluginAiToolDeclaration[];
}): Promise<ChatModelRunResult> {
  const { options, messages, abortSignal, getPluginAiTools } = params;
  if (options.titleMaskRef) {
    options.titleMaskRef.current = undefined;
  }
  const snapshot = _captureTurnSnapshot(options);
  const { turnMessages, consent } = await _prepareChatModelTurn({
    options,
    snapshot,
    messages,
    abortSignal,
  });
  if (consent.status === "stop") {
    return consent.result;
  }
  if (abortSignal?.aborted || snapshot.isGenerationStale()) {
    return { content: [] };
  }
  const { isLocalMode, analyticsApp } = resolveModeAndLogTurn({
    workspaceId: snapshot.workspaceId,
    pageContext: snapshot.currentPageContext,
    isAgentTurn: snapshot.isAgentTurn,
    attachedCount: snapshot.attachedRefs.length,
    mentionCount: turnMessages.mentionCount,
    lastUserMessage: consent.lastUserMessage,
  });
  return _dispatchTurnByMode({
    options,
    snapshot,
    turnMessages,
    consumeConsentAcks: consent.consumeConsentAcks,
    getPluginAiTools,
    analyticsApp,
    isLocalMode,
    abortSignal,
  });
}

/**
 * Builds the Assistant UI model adapter that posts each turn and applies
 * SQL, dashboard blocks, and clarifications to the live page.
 */
export function createChatModelAdapter(
  options: Readonly<CreateChatModelAdapterOptions>,
): ChatModelAdapter {
  const getPluginAiTools = _buildPluginAiToolsGetter(options.activePluginsRef);
  return {
    run: async ({ messages, abortSignal }): Promise<ChatModelRunResult> => {
      try {
        return await _runChatModelTurn({
          options,
          messages,
          abortSignal,
          getPluginAiTools,
        });
      } catch (error) {
        if (abortSignal?.aborted) {
          return { content: [] };
        }
        throw error;
      }
    },
  };
}
