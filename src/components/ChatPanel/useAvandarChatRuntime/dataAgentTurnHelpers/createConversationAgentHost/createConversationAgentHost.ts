import { recordClarificationShown } from "@/components/ChatPanel/recordClarificationShown/recordClarificationShown";
import {
  addAgentDashboardBlock,
  renameAgentDashboard,
} from "@/components/ChatPanel/useAvandarChatRuntime/dashboardBlocks/addAgentDashboardBlock/addAgentDashboardBlock";
import { createDashboardTokenAllocator } from "@/components/ChatPanel/useAvandarChatRuntime/dashboardBlocks/dashboardSnapshotHelpers/dashboardSnapshotHelpers";
import { makeUnmaskedTextFromAliasedText } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/agentTurnDashboardHelpers/agentTurnDashboardHelpers";
import {
  createExplorerShowQuery,
  getTurnQuestionLabel,
} from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/dataAgentTurnHelpers/dataAgentTurnHelpers";
import {
  checkQueryOnDevice,
  showQueryInChat,
} from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/showQueryInChat";
import { TurnOwnershipTracker } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/TurnOwnershipTracker";
import { buildClarificationTurnNumber } from "@/components/privacy/privacy-helpers/generatedSqlAssumptions/generatedSqlAssumptions";
import { approveValuesForHostedModel } from "@/lib/agent/dataAgent/browser/approveValuesForHostedModel/approveValuesForHostedModel";
import { createBrowserDataAgentHost } from "@/lib/agent/dataAgent/browser/createBrowserDataAgentHost";
import { createPlaceholderRestoringHost } from "@/lib/agent/dataAgent/pagePrivacy/createPlaceholderRestoringHost/createPlaceholderRestoringHost";
import { createSqlPlaceholderVault } from "@/lib/agent/dataAgent/pagePrivacy/SqlPlaceholderVault";
import type { DataAgentDataset } from "$/agent/dataAgent/buildDataAgentSystemPrompt";
import type { ChatClarifyRequest } from "$/types/chat.types";
import type {
  AgentConversationState,
  DataAgentConversation,
  DataAgentTurnOptions,
} from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/dataAgentConversation.types";
import type { DataAgent } from "@/lib/agent/dataAgent/createDataAgent/createDataAgent";
import type { DataAgentHost } from "@/lib/agent/dataAgent/DataAgentHost";

/**
 * Results go to the Data Explorer when the user is on it, and for an
 * offline turn that carries no page at all. Any other page, including one
 * the app could not identify, sends them to the chat, which shows them
 * anywhere.
 */
function _isOnDataExplorer(turn: DataAgentTurnOptions): boolean {
  return (
    turn.pageContext?.app === "data-explorer" ||
    (turn.isOffline === true && turn.pageContext === undefined)
  );
}

/**
 * Bias-checks and records a question card the agent shows, then sets it in
 * the current turn's chat panel with its audit id. The turn number counts
 * the turn's card answers. A card whose turn went stale, or stopped being
 * the conversation's current turn, or was stopped while its row was
 * written is not set.
 * The row stays.
 */
async function _showQuestionCard(
  options: Readonly<{
    state: AgentConversationState;
    card: Omit<ChatClarifyRequest, "turnNumber">;
    signal?: AbortSignal;
  }>,
): Promise<void> {
  const { state, card, signal } = options;
  signal?.throwIfAborted();
  const turn = state.turnRef.current;
  if (!_isTurnActive({ state, turn })) {
    return;
  }
  const clarification: ChatClarifyRequest = {
    ...card,
    turnNumber: buildClarificationTurnNumber(turn.apiMessages),
  };
  const auditId = await recordClarificationShown({
    workspaceId: turn.workspaceId,
    clarification,
  });
  if (signal?.aborted || !_isTurnActive({ state, turn })) {
    return;
  }
  turn.chatPanelDispatch.setPendingClarification({
    ...clarification,
    auditId,
  });
}

/**
 * Shows the agent's query where the turn's page sends it, first noting it as
 * the turn's last shown query: `data_explorer` when it goes to the Data
 * Explorer, the turn's app otherwise. The SQL is already restored.
 */
function _showQuery(
  options: Readonly<{
    state: AgentConversationState;
    request: Parameters<DataAgentHost["showQuery"]>[0];
  }>,
): ReturnType<DataAgentHost["showQuery"]> {
  const { state, request } = options;
  request.signal?.throwIfAborted();
  const turn = state.turnRef.current;
  if (turn.abortSignal?.aborted) {
    throw new DOMException("The run was stopped.", "AbortError");
  }
  // A follow-up stops the old ask before it can replace the current turn.
  if (!_isTurnActive({ state, turn })) {
    return Promise.resolve({
      kind: "failed",
      error: "The chat turn was superseded.",
    });
  }
  const isOnExplorer = _isOnDataExplorer(turn);
  state.lastShownQuery = {
    sql: request.sql,
    app: isOnExplorer ? "data_explorer" : turn.analyticsApp,
  };
  if (isOnExplorer) {
    return createExplorerShowQuery(turn)(request);
  }
  return showQueryInChat({
    workspaceId: turn.workspaceId,
    title: getTurnQuestionLabel(turn),
    results: state.results,
    request,
  });
}

function _isTurnActive(options: {
  state: AgentConversationState;
  turn: DataAgentTurnOptions;
}): boolean {
  const { state, turn } = options;
  return (
    TurnOwnershipTracker.ownsAgentTurnClaim(turn) &&
    state.stoppedTurn !== turn &&
    state.turnRef.current === turn &&
    !turn.isStale?.() &&
    !turn.abortSignal?.aborted &&
    !turn.turnCancelSignal?.aborted
  );
}

async function _checkQueryIfActive(options: {
  state: AgentConversationState;
  sql: string;
  signal?: AbortSignal;
}) {
  const turn = options.state.turnRef.current;
  if (!_isTurnActive({ state: options.state, turn })) {
    return { kind: "failed" as const, error: "Aborted" };
  }
  return checkQueryOnDevice({
    workspaceId: turn.workspaceId,
    sql: options.sql,
    signal: options.signal,
  });
}

function _guardHostForTurn(options: {
  host: DataAgentHost;
  state: AgentConversationState;
}): DataAgentHost {
  const { host, state } = options;
  return {
    ...host,
    isTurnActive: () => {
      return _isTurnActive({ state, turn: state.turnRef.current });
    },
    readColumnValues: async (sql, signal) => {
      if (!_isTurnActive({ state, turn: state.turnRef.current })) {
        return [];
      }
      return host.readColumnValues(sql, signal);
    },
    askUser: async (request) => {
      if (!_isTurnActive({ state, turn: state.turnRef.current })) {
        return { kind: "dismissed" };
      }
      return host.askUser(request);
    },
    approveValuesForModel: async (request) => {
      const turn = state.turnRef.current;
      if (!_isTurnActive({ state, turn })) {
        return false;
      }
      // Read from this turn, so a user who signs in mid-chat is asked.
      const isApproved = await approveValuesForHostedModel({
        request,
        workspaceId: turn.workspaceId,
        userId: turn.currentUser?.id,
      });
      return _isTurnActive({ state, turn }) && isApproved;
    },
  };
}

function _createBrowserHost(state: AgentConversationState): DataAgentHost {
  const firstTurn = state.turnRef.current;
  return createBrowserDataAgentHost({
    workspaceId: firstTurn.workspaceId,
    userId: firstTurn.currentUser?.id,
    showQuery: (request) => {
      return _showQuery({ state, request });
    },
    checkQuery: (sql, signal) => {
      return _checkQueryIfActive({ state, sql, signal });
    },
    addDashboardBlock: (request) => {
      const turn = state.turnRef.current;
      return addAgentDashboardBlock({
        turn,
        cards: state.dashboardCards,
        request,
        isCurrentTurn: () => {
          return _isTurnActive({ state, turn });
        },
      });
    },
    renameDashboard: (request) => {
      const turn = state.turnRef.current;
      return renameAgentDashboard({
        turn,
        cards: state.dashboardCards,
        request,
        isCurrentTurn: () => {
          return _isTurnActive({ state, turn });
        },
      });
    },
    showQuestionCard: (card, signal) => {
      return _showQuestionCard({ state, card, signal });
    },
  });
}

/**
 * The browser host for one conversation's agent. Each call reads the
 * current turn, so a follow-up sent from another page shows its result
 * there: in the Data Explorer when the user is on it, in the chat otherwise.
 * The agent never changes the page. Page placeholders in the agent's SQL are
 * restored from the conversation's vault before anything runs, so the
 * explorer and the chat result card get the real SQL.
 */
export function createConversationAgentHost(
  state: AgentConversationState,
): DataAgentHost {
  const browserHost = _createBrowserHost(state);
  return createPlaceholderRestoringHost(
    _guardHostForTurn({ host: browserHost, state }),
    state.sqlVault,
    {
      makeUnmaskedTextFromAliasedText: (text) => {
        return makeUnmaskedTextFromAliasedText({
          registry: state.turnRef.current.dashboardAliases,
          text,
        });
      },
    },
  );
}

/**
 * A new conversation whose agent runs against a conversation host. The host
 * holds the returned object itself, since `askConversationDataAgent`
 * updates its turn and results in place on every turn.
 */
export function createAgentConversation(
  options: Readonly<{
    turnRef: AgentConversationState["turnRef"];
    datasets: readonly DataAgentDataset[];
    createDataAgent: (host: DataAgentHost) => DataAgent;
  }>,
): DataAgentConversation {
  const state: AgentConversationState = {
    turnRef: options.turnRef,
    results: [],
    resultsByTurn: [],
    sqlVault: createSqlPlaceholderVault(),
    dashboardCards: [],
    allocateDashboardToken: createDashboardTokenAllocator(),
  };
  const host = createConversationAgentHost(state);
  return Object.assign(state, {
    datasets: options.datasets,
    dataAgent: options.createDataAgent(host),
  });
}
