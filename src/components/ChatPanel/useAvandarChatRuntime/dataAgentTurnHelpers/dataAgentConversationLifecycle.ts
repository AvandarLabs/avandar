import { abortCurrentTurn } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/abortCurrentTurn";
import {
  buildConversationKey,
  buildConversationOwnerPrefix,
} from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/conversationKeyHelpers";
import {
  getAgentTurnKind,
  hasSkippedAgentTurns,
} from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/getAgentTurnKindHelpers/getAgentTurnKindHelpers";
import { TurnOwnershipTracker } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/TurnOwnershipTracker";
import { runUntilAborted } from "@/lib/utils/runUntilAborted";
import type { AgentDashboardBlockData } from "@/components/ChatPanel/ChatThread/AgentDashboardBlockPart/AgentDashboardBlock";
import type { AgentQueryResultData } from "@/components/ChatPanel/ChatThread/AgentQueryResultPart/AgentQueryResult";
import type {
  AgentConversationState,
  DataAgentConversation,
  DataAgentTurnOptions,
} from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/dataAgentConversation.types";
import type { TurnOwnershipClaim } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/TurnOwnershipTracker";

/** The conversation a turn goes to, and whether the turn is a hosted retry. */
export type TurnConversation = {
  conversation: DataAgentConversation;
  isNew: boolean;
  /** A hosted Try again of the latest answer after a kept reply. */
  isRetry: boolean;
};

type ConversationLookupOptions = {
  conversations: Map<string, DataAgentConversation>;
  turn: Readonly<DataAgentTurnOptions>;
  /** Synchronous, so two turns sent at once cannot both create one. */
  createConversation: (
    turnRef: AgentConversationState["turnRef"],
  ) => DataAgentConversation;
};

type TurnClaimOptions = Pick<
  ConversationLookupOptions,
  "conversations" | "turn"
> & {
  /** The claim the turn's runner took before its setup, if it took one. */
  preclaimed?: TurnOwnershipClaim;
};

/** Returns the conversation map owned by `scope`, or `fallback` when absent. */
export function getScopedConversations(options: {
  byScope: WeakMap<object, Map<string, DataAgentConversation>>;
  fallback: Map<string, DataAgentConversation>;
  scope: object | undefined;
}): Map<string, DataAgentConversation> {
  const { byScope, fallback, scope } = options;
  if (!scope) {
    return fallback;
  }
  const existing = byScope.get(scope);
  if (existing) {
    return existing;
  }
  const created = new Map<string, DataAgentConversation>();
  byScope.set(scope, created);
  return created;
}

function _dropOtherChats(
  options: Readonly<{
    conversations: Map<string, DataAgentConversation>;
    turn: Readonly<DataAgentTurnOptions>;
  }>,
): void {
  const { conversations, turn } = options;
  const key = buildConversationKey(turn);
  const dropAllInScope = turn.conversationScope !== undefined;
  const ownerPrefix = buildConversationOwnerPrefix(turn);
  [...conversations.keys()].forEach((otherKey) => {
    if (
      otherKey !== key &&
      (dropAllInScope || otherKey.startsWith(ownerPrefix))
    ) {
      const otherConversation = conversations.get(otherKey);
      if (otherConversation) {
        abortCurrentTurn({ conversation: otherConversation });
      }
      conversations.delete(otherKey);
    }
  });
}

/**
 * Claims the turn, or keeps the claim its runner took. Returns a check that
 * holds while no newer turn has claimed the workspace, or undefined when the
 * turn was already overtaken.
 */
export function claimConversationTurn(
  options: Readonly<TurnClaimOptions>,
): (() => boolean) | undefined {
  const { conversations, turn } = options;
  const key = options.preclaimed?.key ?? buildConversationKey(turn);
  const seq =
    options.preclaimed?.seq ??
    TurnOwnershipTracker.claimConversationTurnOwnership({
      conversations,
      key,
      turn,
    });
  if (seq === undefined) {
    return undefined;
  }
  return () => {
    return TurnOwnershipTracker.stillOwnsConversationTurn({
      conversations,
      key,
      turn,
      seq,
    });
  };
}

/**
 * Returns the wait for an ask that must settle before `turn` can be asked,
 * after stopping that ask: this conversation's own, or one an older turn
 * left running in another conversation of the workspace. Undefined when
 * there is none, so the turn can claim the conversation in the same stack.
 */
export function stopEarlierAsk(
  options: Readonly<Pick<TurnClaimOptions, "conversations" | "turn">>,
): Promise<unknown> | undefined {
  const { conversations, turn } = options;
  const conversation = conversations.get(buildConversationKey(turn));
  if (conversation?.activeAsk) {
    abortCurrentTurn({ conversation });
  }
  const settled =
    conversation?.activeAsk?.catch(() => {
      // The stopped turn reports its own failure.
    }) ?? TurnOwnershipTracker.waitForSupersededTurnClaims(turn);
  return settled === undefined
    ? undefined
    : runUntilAborted({
        signal: turn.abortSignal,
        operation: () => {
          return settled;
        },
      });
}

function _getConversation(options: Readonly<ConversationLookupOptions>): {
  conversation: DataAgentConversation;
  isNew: boolean;
} {
  const { conversations, turn } = options;
  const key = buildConversationKey(turn);
  const existing = conversations.get(key);
  if (existing) {
    return { conversation: existing, isNew: false };
  }
  const conversation = options.createConversation({ current: turn });
  _dropOtherChats({ conversations, turn });
  conversations.set(key, conversation);
  return { conversation, isNew: true };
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
  abortCurrentTurn({ conversation });
  if (conversations.get(key) === conversation) {
    conversations.delete(key);
  }
}

/**
 * Gets the conversation for a turn after the caller has drained its ask.
 * A rewind replaces it so the agent starts from the earlier thread.
 */
export function getTurnConversation(
  options: Readonly<ConversationLookupOptions>,
): TurnConversation {
  const { turn } = options;
  const found = _getConversation(options);
  const { conversation } = found;
  const { lastAsk } = conversation;
  const kind = getAgentTurnKind({ lastAsk, apiMessages: turn.apiMessages });
  const shouldRebuild =
    kind === "rewound" ||
    (turn.isOffline === true &&
      hasSkippedAgentTurns({ lastAsk, apiMessages: turn.apiMessages }));
  if (!shouldRebuild) {
    return {
      ...found,
      isRetry:
        kind === "same_thread" &&
        lastAsk?.isKept === true &&
        turn.isOffline !== true,
    };
  }
  _dropConversation({
    conversations: options.conversations,
    turn,
    conversation,
  });
  return { ..._getConversation(options), isRetry: false };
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
