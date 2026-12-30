import { createAbortError } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/createAbortError";

export { recordConversationAsk } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/recordConversationAsk";
import { ChatAnalyticsPayloads } from "@/components/ChatPanel/useAvandarChatRuntime/ChatAnalyticsPayloads/ChatAnalyticsPayloads";
import { getAgentTurnKind } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/getAgentTurnKind/getAgentTurnKind";
import { isTurnKept } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/isTurnKept";
import { makeConversationKeyFromTurn } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/makeConversationKeyFromTurn";
import { TurnOwnershipTracker } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/TurnOwnershipTracker";
import { AnalyticsClient } from "@/lib/analytics/AnalyticsClient";
import type { AgentDashboardBlockData } from "@/components/ChatPanel/ChatThread/AgentDashboardBlockPart/AgentDashboardBlock";
import type { AgentQueryResultData } from "@/components/ChatPanel/ChatThread/AgentQueryResultPart/AgentQueryResult";
import type {
  AgentConversationState,
  DataAgentConversation,
  DataAgentTurnOptions,
} from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/dataAgentConversation.types";
import type { TurnOwnershipClaim } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/TurnOwnershipTracker";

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
  preclaimed?: TurnOwnershipClaim;
  createConversation: (
    turnRef: AgentConversationState["turnRef"],
  ) => Promise<DataAgentConversation>;
};

function _dropOtherChats(
  options: Readonly<{
    conversations: Map<string, DataAgentConversation>;
    turn: Readonly<DataAgentTurnOptions>;
  }>,
): void {
  const { conversations, turn } = options;
  const key = makeConversationKeyFromTurn(turn);
  [...conversations.keys()].forEach((otherKey) => {
    if (otherKey !== key && otherKey.startsWith(`${turn.workspaceId}:`)) {
      const other = conversations.get(otherKey);
      other?.activeTurnController?.abort();
      other?.dataAgent.agent.abort();
      conversations.delete(otherKey);
    }
  });
}

async function _stopActiveAsk(
  options: Readonly<{
    conversation: DataAgentConversation;
    activeAsk: Promise<unknown>;
  }>,
): Promise<void> {
  const { conversation, activeAsk } = options;
  conversation.lastShownQuery = undefined;
  conversation.stoppedTurn = conversation.turnRef.current;
  if (!conversation.turnRef.current.turnCancelSignal?.aborted) {
    conversation.activeTurnController?.abort();
    conversation.dataAgent.agent.abort();
  }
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
  const key = makeConversationKeyFromTurn(turn);
  const existing = conversations.get(key);
  if (existing) {
    return {
      conversation: existing,
      isNew: false,
      owned: TurnOwnershipTracker.stillOwnsConversationTurn({
        conversations,
        key,
        turn,
        seq,
      }),
    };
  }
  const conversation = await options.createConversation({ current: turn });
  return _adoptCreatedConversation({
    conversations,
    turn,
    seq,
    conversation,
  });
}

/** Stores a newly created conversation unless its turn was overtaken. */
function _adoptCreatedConversation(
  options: Readonly<{
    conversations: Map<string, DataAgentConversation>;
    turn: Readonly<DataAgentTurnOptions>;
    seq: number;
    conversation: DataAgentConversation;
  }>,
): {
  conversation: DataAgentConversation;
  isNew: boolean;
  owned: boolean;
} {
  const { conversations, turn, seq, conversation } = options;
  const key = makeConversationKeyFromTurn(turn);
  if (_isTurnCanceled(turn)) {
    conversation.dataAgent.agent.abort();
    throw createAbortError();
  }
  if (
    !TurnOwnershipTracker.stillOwnsConversationTurn({
      conversations,
      key,
      turn,
      seq,
    })
  ) {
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
  const key = makeConversationKeyFromTurn(options.turn);
  conversation.activeTurnController?.abort();
  conversation.dataAgent.agent.abort();
  if (conversations.get(key) === conversation) {
    conversations.delete(key);
  }
}

type OwnedConversationOptions = {
  conversation: DataAgentConversation;
  turn: Readonly<DataAgentTurnOptions>;
  isOwner: () => boolean;
};

/**
 * Stops every ask still running in a conversation before a newer turn takes
 * it over. Returns false once that turn loses ownership and throws an
 * `AbortError` when the turn is canceled while waiting.
 *
 * Called by `resolveTurnConversation` and `askConversationDataAgent`.
 */
export async function stopActiveAskIfOwner(
  options: Readonly<OwnedConversationOptions>,
): Promise<boolean> {
  const { conversation, turn, isOwner } = options;
  while (conversation.activeAsk) {
    if (!isOwner()) {
      return false;
    }
    await _stopActiveAsk({
      conversation,
      activeAsk: conversation.activeAsk,
    });
    if (_isTurnCanceled(turn)) {
      throw createAbortError();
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

async function _takeOverExistingConversation(
  options: OwnedConversationOptions,
): Promise<TurnConversation | undefined> {
  const { conversation, turn, isOwner } = options;
  if (!isOwner()) {
    return _unownedConversation({ conversation, isOwner });
  }
  if (conversation.activeAsk) {
    const keptOwnership = await stopActiveAskIfOwner(options);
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

/** Claims the turn, or keeps its earlier claim, for one conversation. */
function _claimTurnOwnership(options: Readonly<ConversationLookupOptions>): {
  key: string;
  seq: number;
  isOwner: () => boolean;
} {
  const { conversations, turn } = options;
  const key = options.preclaimed?.key ?? makeConversationKeyFromTurn(turn);
  const seq =
    options.preclaimed?.seq ??
    TurnOwnershipTracker.claimConversationTurnOwnership({
      conversations,
      key,
      turn,
    });
  if (seq === undefined) {
    throw createAbortError();
  }
  const isOwner = () => {
    return TurnOwnershipTracker.stillOwnsConversationTurn({
      conversations,
      key,
      turn,
      seq,
    });
  };
  return { key, seq, isOwner };
}

/**
 * Resolves the conversation for this turn, stopping any active run and
 * replacing the conversation when the thread rewound.
 */
export async function resolveTurnConversation(
  options: Readonly<ConversationLookupOptions>,
): Promise<TurnConversation> {
  const { conversations, turn } = options;
  const { key, seq, isOwner } = _claimTurnOwnership(options);
  await TurnOwnershipTracker.waitForSupersededTurnClaims(turn);
  const existing = conversations.get(key);
  if (existing) {
    const resolved = await _takeOverExistingConversation({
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
    throw createAbortError();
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
