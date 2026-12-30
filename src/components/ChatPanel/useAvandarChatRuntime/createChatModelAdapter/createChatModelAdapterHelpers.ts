import { PLUGIN_AI_TOOLS } from "$/agent/dataAgent/pluginAiTools.gen";
import { createChatTurnProgressReporter } from "@/components/ChatPanel/ChatTurnProgress/createChatTurnProgressReporter/createChatTurnProgressReporter";
import { DataAgentFeature } from "@/lib/agent/dataAgent/browser/DataAgentFeature";
import type { PluginAiToolDeclaration } from "$/agent/dataAgent/pluginAiTools.types";
import type { ChatPageContext } from "$/models/chat/ChatPageContext/ChatPageContext";
import type { Gadget } from "$/models/gadgets/Gadget/Gadget";
import type { User } from "$/models/User/User";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { ChatSessionKind } from "@/components/ChatPanel/ChatSessionIndex/ChatSessionIndex";
import type { ChatTurnProgressReporter } from "@/components/ChatPanel/ChatTurnProgress/createChatTurnProgressReporter/createChatTurnProgressReporter";
import type {
  CreateChatModelAdapterOptions,
  TurnContextSnapshot,
} from "@/components/ChatPanel/useAvandarChatRuntime/createChatModelAdapter/createChatModelAdapter";
import type { ActivePlugin } from "@/lib/plugins/getActivePluginsFromLoadablePlugins/getActivePluginsFromLoadablePlugins";
import type { DashboardEditorAppState } from "@/views/DashboardApp/DashboardEditorStateManager/DashboardEditorStateManager";
import type { ChatModelRunResult } from "@assistant-ui/react";
import type { MutableRefObject } from "react";

type TurnChatPanelDispatchParams = {
  options: Readonly<CreateChatModelAdapterOptions>;
  isTurnAbandoned: () => boolean;
  workspaceId: Workspace.Id;
  userId: string | undefined;
  sessionId: string | undefined;
  assistantMessageId: string | undefined;
  onClarificationChange?: (isShown: boolean) => void;
};

type AbandonmentGuards = {
  generation: number;
  isGenerationStale: () => boolean;
  isTurnAbandoned: () => boolean;
  getAbandonedResult: () => ChatModelRunResult;
  finishIfCurrent: (result: ChatModelRunResult) => ChatModelRunResult;
};

type TurnRefs = {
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

/**
 * Wraps the chat panel dispatch for a single turn so clarification updates
 * attach the assistant message id and sync active session refs safely.
 * `captureTurnSnapshot` installs this dispatch for one turn.
 */
export function makeTurnChatPanelDispatchFromParams(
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
      params.onClarificationChange?.(clarification !== undefined);
      const nextClarification =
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
          options.pendingClarificationRef.current = nextClarification;
        }
        if (options.activeSessionSnapshotRef && activeSnapshot) {
          options.activeSessionSnapshotRef.current = {
            ...activeSnapshot,
            pendingClarification: nextClarification,
          };
        }
      }
      options.chatPanelDispatch.setPendingClarification(nextClarification);
    },
  };
}

/**
 * Returns a getter that resolves the AI tool declarations for currently active
 * workspace plugins. `createChatModelAdapter` reads plugin tools for the live
 * adapter.
 */
export function makePluginAiToolsGetterFromActivePluginsRef(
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

/**
 * Creates a turn progress reporter when the runtime supplied an assistant
 * message id. `captureTurnSnapshot` attaches the optional reporter to the
 * turn snapshot.
 */
export function createOptionalTurnProgressReporter(
  options: Readonly<{
    assistantMessageId: string | undefined;
    isAbandoned: () => boolean;
    signal: AbortSignal;
  }>,
): ChatTurnProgressReporter | undefined {
  return options.assistantMessageId === undefined
    ? undefined
    : createChatTurnProgressReporter({
        messageId: options.assistantMessageId,
        isAbandoned: options.isAbandoned,
        signal: options.signal,
      });
}

function _createAbandonmentGuards(
  options: Readonly<{
    chatGenerationRef: MutableRefObject<number>;
    abortSignal: AbortSignal;
  }>,
): AbandonmentGuards {
  const generation = options.chatGenerationRef.current;
  const isGenerationStale = (): boolean => {
    return options.chatGenerationRef.current !== generation;
  };
  const isTurnAbandoned = (): boolean => {
    return Boolean(options.abortSignal?.aborted) || isGenerationStale();
  };
  const getAbandonedResult = (): ChatModelRunResult => {
    return Boolean(options.abortSignal?.aborted) && !isGenerationStale()
      ? { content: [], status: { type: "incomplete", reason: "cancelled" } }
      : { content: [] };
  };
  return {
    generation,
    isGenerationStale,
    isTurnAbandoned,
    getAbandonedResult,
    finishIfCurrent: (result: ChatModelRunResult): ChatModelRunResult => {
      return isTurnAbandoned() ? getAbandonedResult() : result;
    },
  };
}

function _readTurnRefs(
  options: Readonly<CreateChatModelAdapterOptions>,
): TurnRefs {
  const sessionKind = options.sessionKindRef.current;
  const isAgentTurn = sessionKind === "data" && DataAgentFeature.isEnabled();
  return {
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

/**
 * Captures per-turn refs, guards, dispatch, and progress reporter.
 * `createChatModelAdapter` takes this snapshot at the start of one turn.
 */
export function captureTurnSnapshot(
  params: Readonly<{
    options: Readonly<CreateChatModelAdapterOptions>;
    abortSignal: AbortSignal;
    assistantMessageId: string | undefined;
  }>,
): TurnContextSnapshot {
  const { options, abortSignal, assistantMessageId } = params;
  const guards = _createAbandonmentGuards({
    chatGenerationRef: options.chatGenerationRef,
    abortSignal,
  });
  const refs = _readTurnRefs(options);
  let didShowQuestionCard = false;
  return {
    ...guards,
    ...refs,
    didShowQuestionCard: () => {
      return didShowQuestionCard;
    },
    chatPanelDispatch: makeTurnChatPanelDispatchFromParams({
      options,
      isTurnAbandoned: guards.isTurnAbandoned,
      workspaceId: refs.workspaceId,
      userId: refs.currentUser?.id,
      sessionId: refs.sessionId,
      assistantMessageId,
      onClarificationChange: (isShown) => {
        didShowQuestionCard = isShown;
      },
    }),
    progress: createOptionalTurnProgressReporter({
      assistantMessageId,
      isAbandoned: guards.isTurnAbandoned,
      signal: abortSignal,
    }),
  };
}
