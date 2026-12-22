import { ChatAnalyticsPayloads } from "@/components/ChatPanel/useAvandarChatRuntime/ChatAnalyticsPayloads/ChatAnalyticsPayloads";
import {
  createAgentAskRecord,
  getAgentTurnKind,
} from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/getAgentTurnKind/getAgentTurnKind";
import {
  claimConversationTurnOwnership,
  stillOwnsConversationTurn,
} from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/turnOwnershipTracker";
import { AnalyticsClient } from "@/lib/analytics/AnalyticsClient";
import type { AgentDashboardBlockData } from "@/components/ChatPanel/ChatThread/AgentDashboardBlockPart/AgentDashboardBlock";
import type { AgentQueryResultData } from "@/components/ChatPanel/ChatThread/AgentQueryResultPart/AgentQueryResult";
import type {
  AgentConversationState,
  DataAgentConversation,
  DataAgentTurnOptions,
} from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/dataAgentConversation.types";

export { askAndRememberBlocks } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/askAndRememberBlocks";

/** The conversation a turn goes to, and whether the turn is a hosted retry. */
export type TurnConversation = {
  conversation: DataAgentConversation;
  isNew: boolean;
  /** A hosted Try again of the latest answer after a kept reply. */
  isRetry: boolean;
  /** False when a newer turn took ownership during async setup. */
  owned: boolean;
  /** Rechecks ownership across the caller's awaited hand-off. */
  isOwner: () => boolean;
};

type ConversationLookupOptions = {
  conversations: Map<string, DataAgentConversation>;
  turn: Readonly<DataAgentTurnOptions>;
  preclaimed?: { key: string; seq: number };
  createConversation: (
    turnRef: AgentConversationState["turnRef"],
  ) => Promise<DataAgentConversation>;
};

/** The map key of a turn's conversation: one per workspace and chat. */
export function buildConversationKey(
  turn: Readonly<Pick<DataAgentTurnOptions, "workspaceId" | "chatGeneration">>,
): string {
  return `${turn.workspaceId}:${turn.chatGeneration}`;
}

function _dropOtherChats(
  options: Readonly<{
    conversations: Map<string, DataAgentConversation>;
    turn: Readonly<DataAgentTurnOptions>;
  }>,
): void {
  const { conversations, turn } = options;
  const key = buildConversationKey(turn);
  [...conversations.keys()].forEach((otherKey) => {
    if (otherKey !== key && otherKey.startsWith(`${turn.workspaceId}:`)) {
      const other = conversations.get(otherKey);
      other?.activeTurnController?.abort();
      other?.dataAgent.agent.abort();
      conversations.delete(otherKey);
    }
  });
}

/** Stops an in-progress ask and waits for it to settle. */
export async function stopActiveAsk(
  conversation: DataAgentConversation,
  activeAsk: Promise<unknown>,
): Promise<void> {
  conversation.lastShownQuery = undefined;
  conversation.stoppedTurn = conversation.turnRef.current;
  conversation.activeTurnController?.abort();
  conversation.dataAgent.agent.abort();
  await activeAsk.catch(() => {
    // The stopped turn reports its own failure.
  });
}

function _isTurnCanceled(turn: Readonly<DataAgentTurnOptions>): boolean {
  return Boolean(turn.abortSignal?.aborted);
}

async function _getConversation(
  options: Readonly<ConversationLookupOptions> & { seq: number },
): Promise<{
  conversation: DataAgentConversation;
  isNew: boolean;
  owned: boolean;
}> {
  const { conversations, turn, seq } = options;
  const key = buildConversationKey(turn);
  const existing = conversations.get(key);
  if (existing) {
    return {
      conversation: existing,
      isNew: false,
      owned: stillOwnsConversationTurn({ conversations, key, turn, seq }),
    };
  }
  const conversation = await options.createConversation({ current: turn });
  if (_isTurnCanceled(turn)) {
    conversation.dataAgent.agent.abort();
    throw _createAbortError();
  }
  if (!stillOwnsConversationTurn({ conversations, key, turn, seq })) {
    conversation.dataAgent.agent.abort();
    return { conversation, isNew: false, owned: false };
  }
  const raced = conversations.get(key);
  if (raced) {
    conversation.dataAgent.agent.abort();
    return { conversation: raced, isNew: false, owned: true };
  }
  _dropOtherChats({ conversations, turn });
  conversations.set(key, conversation);
  return { conversation, isNew: true, owned: true };
}

function _dropConversation(
  options: Readonly<{
    conversations: Map<string, DataAgentConversation>;
    turn: Readonly<DataAgentTurnOptions>;
    conversation: DataAgentConversation;
  }>,
): void {
  const { conversations, conversation } = options;
  const key = buildConversationKey(options.turn);
  conversation.activeTurnController?.abort();
  conversation.dataAgent.agent.abort();
  if (conversations.get(key) === conversation) {
    conversations.delete(key);
  }
}

async function _stopActiveIfOwner(options: {
  conversation: DataAgentConversation;
  turn: Readonly<DataAgentTurnOptions>;
  isOwner: () => boolean;
}): Promise<boolean> {
  const { conversation, turn, isOwner } = options;
  while (conversation.activeAsk) {
    if (!isOwner()) {
      return false;
    }
    await stopActiveAsk(conversation, conversation.activeAsk);
    if (_isTurnCanceled(turn)) {
      throw _createAbortError();
    }
    if (!isOwner()) {
      return false;
    }
  }
  return isOwner();
}

function _unownedConversation(options: {
  conversation: DataAgentConversation;
  isOwner: () => boolean;
}): TurnConversation {
  return { ...options, isNew: false, isRetry: false, owned: false };
}

async function _resolveExistingConversation(options: {
  conversation: DataAgentConversation;
  turn: Readonly<DataAgentTurnOptions>;
  isOwner: () => boolean;
}): Promise<TurnConversation | undefined> {
  const { conversation, turn, isOwner } = options;
  if (!isOwner()) {
    return _unownedConversation({ conversation, isOwner });
  }
  if (conversation.activeAsk) {
    const keptOwnership = await _stopActiveIfOwner(options);
    if (!keptOwnership) {
      return _unownedConversation({ conversation, isOwner });
    }
  }
  if (!isOwner()) {
    return _unownedConversation({ conversation, isOwner });
  }
  const { lastAsk } = conversation;
  const kind = getAgentTurnKind({ lastAsk, apiMessages: turn.apiMessages });
  if (kind === "rewound") {
    return undefined;
  }
  return {
    conversation,
    isNew: false,
    owned: isOwner(),
    isRetry:
      kind === "same_thread" &&
      lastAsk?.isKept === true &&
      turn.isOffline !== true,
    isOwner,
  };
}

/**
 * Resolves the conversation for this turn, stopping any active run and
 * replacing the conversation when the thread rewound.
 */
export async function resolveTurnConversation(
  options: Readonly<ConversationLookupOptions>,
): Promise<TurnConversation> {
  const { conversations, turn } = options;
  const key = options.preclaimed?.key ?? buildConversationKey(turn);
  const seq =
    options.preclaimed?.seq ??
    claimConversationTurnOwnership({ conversations, key, turn });
  const isOwner = () => {
    return stillOwnsConversationTurn({ conversations, key, turn, seq });
  };
  const existing = conversations.get(key);
  if (existing) {
    const resolved = await _resolveExistingConversation({
      conversation: existing,
      turn,
      isOwner,
    });
    if (!isOwner()) {
      return _unownedConversation({ conversation: existing, isOwner });
    }
    if (resolved) {
      return { ...resolved, owned: resolved.owned && isOwner() };
    }
    _dropConversation({ conversations, turn, conversation: existing });
  }
  const found = await _getConversation({ ...options, seq });
  if (_isTurnCanceled(turn)) {
    throw _createAbortError();
  }
  return {
    ...found,
    isRetry: false,
    owned: found.owned && isOwner(),
    isOwner,
  };
}

/** Attaches fresh per-turn result/card lists and clears prior turn state. */
export function startConversationTurn(
  options: Readonly<{
    conversation: DataAgentConversation;
    turn: Readonly<DataAgentTurnOptions>;
  }>,
): {
  results: AgentQueryResultData[];
  dashboardCards: AgentDashboardBlockData[];
} {
  const { conversation, turn } = options;
  const results: AgentQueryResultData[] = [];
  const dashboardCards: AgentDashboardBlockData[] = [];
  conversation.turnRef.current = turn;
  conversation.results = results;
  conversation.resultsByTurn.push(results);
  conversation.dashboardCards = dashboardCards;
  conversation.lastShownQuery = undefined;
  turn.chatPanelDispatch.setPendingClarification(undefined);
  return { results, dashboardCards };
}

function _createAbortError(): Error {
  const error = new Error("Aborted");
  error.name = "AbortError";
  return error;
}

/** True when a turn's reply, card acknowledgements, and analytics are kept. */
export function isTurnKept(
  options: Readonly<{
    conversation: DataAgentConversation;
    turn: Readonly<DataAgentTurnOptions>;
  }>,
): boolean {
  const { conversation, turn } = options;
  return (
    !turn.isStale?.() &&
    !turn.abortSignal?.aborted &&
    conversation.stoppedTurn !== turn &&
    conversation.turnRef.current === turn
  );
}

function _bindTurnAbortController(options: {
  conversation: DataAgentConversation;
  turn: Readonly<DataAgentTurnOptions>;
}): { controller: AbortController; cleanup: () => void } {
  const { conversation, turn } = options;
  const controller = new AbortController();
  conversation.activeTurnController = controller;
  (turn as { turnCancelSignal?: AbortSignal }).turnCancelSignal =
    controller.signal;
  const onAbort = (): void => {
    controller.abort();
    if (conversation.turnRef.current === turn) {
      conversation.lastShownQuery = undefined;
      conversation.stoppedTurn = turn;
      conversation.dataAgent.agent.abort();
    }
  };
  turn.abortSignal?.addEventListener("abort", onAbort, { once: true });
  return {
    controller,
    cleanup: () => {
      turn.abortSignal?.removeEventListener("abort", onAbort);
      if (conversation.activeTurnController === controller) {
        conversation.activeTurnController = undefined;
      }
    },
  };
}

/** Runs `ask` and records whether the reply was kept on the conversation. */
export async function recordConversationAsk<Reply>(
  options: Readonly<{
    conversation: DataAgentConversation;
    turn: Readonly<DataAgentTurnOptions>;
    ask: (signal: AbortSignal) => Promise<Reply>;
  }>,
): Promise<Reply> {
  const { conversation, turn } = options;
  const record = (isKept: boolean): void => {
    if (conversation.turnRef.current === turn) {
      if (isKept) { conversation.hasCommittedInitialRecap = true; }
      conversation.lastAsk = createAgentAskRecord({
        apiMessages: turn.apiMessages,
        isKept,
      });
    }
  };
  if (turn.abortSignal?.aborted) {
    record(false);
    throw _createAbortError();
  }
  const bound = _bindTurnAbortController({ conversation, turn });
  try {
    const reply = await options.ask(bound.controller.signal);
    if (turn.abortSignal?.aborted) {
      record(false);
      throw _createAbortError();
    }
    record(isTurnKept({ conversation, turn }));
    return reply;
  } catch (error) {
    record(false);
    throw error;
  } finally {
    bound.cleanup();
  }
}

/** Logs `chat.sql_generated` once for a kept answer that displayed a query. */
export function logShownQuery(
  options: Readonly<{
    conversation: DataAgentConversation;
    turn: Readonly<DataAgentTurnOptions>;
  }>,
): void {
  const { conversation, turn } = options;
  const shownQuery = conversation.lastShownQuery;
  if (shownQuery === undefined || !isTurnKept({ conversation, turn })) {
    return;
  }
  void AnalyticsClient.logEvent({
    event: "chat.sql_generated",
    workspaceId: turn.workspaceId,
    app: shownQuery.app,
    payload: ChatAnalyticsPayloads.fromSql(shownQuery.sql),
  });
}
