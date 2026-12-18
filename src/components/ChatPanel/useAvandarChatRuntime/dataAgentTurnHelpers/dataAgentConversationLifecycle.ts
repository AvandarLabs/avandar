import { ChatAnalyticsPayloads } from "@/components/ChatPanel/useAvandarChatRuntime/ChatAnalyticsPayloads/ChatAnalyticsPayloads";
import {
  createAgentAskRecord,
  getAgentTurnKind,
} from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/getAgentTurnKind/getAgentTurnKind";
import { AnalyticsClient } from "@/lib/analytics/AnalyticsClient";
import type { AgentContextBlocks } from "$/agent/mentions/buildAgentContextBlocks";
import type { AgentDashboardBlockData } from "@/components/ChatPanel/ChatThread/AgentDashboardBlockPart/AgentDashboardBlock";
import type { AgentQueryResultData } from "@/components/ChatPanel/ChatThread/AgentQueryResultPart/AgentQueryResult";
import type {
  AgentConversationState,
  DataAgentConversation,
  DataAgentTurnOptions,
} from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/dataAgentConversation.types";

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
      const otherConversation = conversations.get(otherKey);
      if (otherConversation) {
        _abortCurrentTurn({ conversation: otherConversation });
      }
      conversations.delete(otherKey);
    }
  });
}

/** Aborts the agent's run and marks the turn it answers as stopped. */
function _abortCurrentTurn(
  options: Readonly<{ conversation: DataAgentConversation; reason?: unknown }>,
): void {
  const { conversation, reason } = options;
  conversation.lastShownQuery = undefined;
  conversation.stoppedTurn = conversation.turnRef.current;
  if (conversation.activeAskController) {
    conversation.activeAskController.abort(reason);
  } else {
    conversation.dataAgent.agent.abort();
  }
}

/**
 * Stops an in-progress ask and waits for it to settle, so `turn` can be
 * asked. Throws the abort reason when `turn` was itself stopped while it
 * waited, so that it never stops a newer turn's run.
 */
export async function stopActiveAsk(
  options: Readonly<{
    conversation: DataAgentConversation;
    activeAsk: Promise<unknown>;
    turn: Readonly<DataAgentTurnOptions>;
  }>,
): Promise<void> {
  options.turn.abortSignal?.throwIfAborted();
  _abortCurrentTurn({ conversation: options.conversation });
  await options.activeAsk.catch(() => {
    // The stopped turn reports its own failure.
  });
  options.turn.abortSignal?.throwIfAborted();
}

async function _askAgent(
  conversation: DataAgentConversation,
  text: string,
): Promise<Awaited<ReturnType<DataAgentConversation["dataAgent"]["ask"]>>> {
  const { abortSignal } = conversation.turnRef.current;
  abortSignal?.throwIfAborted();
  const controller = new AbortController();
  conversation.activeAskController = controller;
  const onAbort = (): void => {
    _abortCurrentTurn({ conversation, reason: abortSignal?.reason });
  };
  abortSignal?.addEventListener("abort", onAbort, { once: true });
  try {
    return await conversation.dataAgent.ask(text, controller.signal);
  } finally {
    abortSignal?.removeEventListener("abort", onAbort);
    conversation.activeAskController = undefined;
  }
}

function _rememberBlocks(
  options: Readonly<{
    conversation: DataAgentConversation;
    blocks: AgentContextBlocks;
  }>,
): void {
  const { conversation, blocks } = options;
  conversation.lastPageBlock = blocks.pageBlock ?? conversation.lastPageBlock;
  conversation.lastAttachedBlock = blocks.attachedBlock;
}

function _countTranscriptMessages(conversation: DataAgentConversation): number {
  return conversation.dataAgent.agent.state.messages.length;
}

/**
 * Asks the agent and remembers the blocks it was sent once the transcript
 * records the user turn.
 */
export async function askAndRememberBlocks(
  conversation: DataAgentConversation,
  blocks: AgentContextBlocks,
  text: string,
): Promise<Awaited<ReturnType<typeof _askAgent>>> {
  const transcriptLength = _countTranscriptMessages(conversation);
  try {
    const reply = await _askAgent(conversation, text);
    _rememberBlocks({ conversation, blocks });
    return reply;
  } catch (error) {
    if (_countTranscriptMessages(conversation) > transcriptLength) {
      _rememberBlocks({ conversation, blocks });
    }
    throw error;
  }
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
  _abortCurrentTurn({ conversation });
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
  if (kind !== "rewound") {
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

/**
 * Publishes `activeAsk` synchronously for `_askTurnConversation` and
 * `askConversationDataAgent`, so another turn waits through reply recording.
 * Calls `onKept` only when the ask completes successfully and the turn is
 * still current, has not been stopped, and is not stale.
 */
export async function recordConversationAsk<Reply>(
  options: Readonly<{
    conversation: DataAgentConversation;
    turn: Readonly<DataAgentTurnOptions>;
    ask: () => Promise<Reply>;
    onKept: () => void;
  }>,
): Promise<Reply> {
  const { conversation, turn } = options;
  const transcriptLength = _countTranscriptMessages(conversation);
  const record = (isKept: boolean): void => {
    if (conversation.turnRef.current === turn) {
      conversation.lastAsk = createAgentAskRecord({
        apiMessages: turn.apiMessages,
        isKept,
      });
    }
  };
  const ask = options.ask().then(
    (reply) => {
      const isKept =
        conversation.turnRef.current === turn &&
        conversation.stoppedTurn !== turn &&
        !turn.abortSignal?.aborted &&
        !turn.isStale?.();
      record(isKept);
      if (isKept) {
        options.onKept();
      }
      return reply;
    },
    (error: unknown) => {
      if (_countTranscriptMessages(conversation) > transcriptLength) {
        record(false);
      }
      throw error;
    },
  );
  conversation.activeAsk = ask;
  try {
    return await ask;
  } finally {
    conversation.activeAsk = undefined;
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
  if (shownQuery === undefined) {
    return;
  }
  void AnalyticsClient.logEvent({
    event: "chat.sql_generated",
    workspaceId: turn.workspaceId,
    app: shownQuery.app,
    payload: ChatAnalyticsPayloads.fromSql(shownQuery.sql),
  });
}
