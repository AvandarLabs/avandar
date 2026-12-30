import { createAgentStepListener } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/createAgentStepListener/createAgentStepListener";
import {
  createAgentAskRecord,
  getAgentTurnKind,
  hasSkippedAgentTurns,
} from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/getAgentTurnKindHelpers/getAgentTurnKindHelpers";
import { runUntilAborted } from "@/lib/utils/runUntilAborted";
import type { AgentContextBlocks } from "$/agent/mentions/buildAgentContextBlocks";
import type { AgentDashboardBlockData } from "@/components/ChatPanel/ChatThread/AgentDashboardBlockPart/AgentDashboardBlock";
import type { AgentQueryResultData } from "@/components/ChatPanel/ChatThread/AgentQueryResultPart/AgentQueryResult";
import type {
  AgentConversationState,
  DataAgentConversation,
  DataAgentTurnOptions,
  RecordConversationAskOptions,
} from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/dataAgentConversation.types";
import type { DataAgentAskOptions } from "@/lib/agent/dataAgent/createDataAgent/createDataAgent.types";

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

function _isAbortError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "name" in error &&
    error.name === "AbortError"
  );
}

function _buildOwnerPrefix(
  turn: Readonly<Pick<DataAgentTurnOptions, "workspaceId" | "currentUser">>,
): string {
  return JSON.stringify([turn.workspaceId, turn.currentUser?.id ?? ""]).slice(
    0,
    -1,
  );
}

/**
 * The map key of a turn's conversation: scoped by workspace, user, session,
 * and generation using JSON encoding so delimiters in IDs cannot collide.
 */
export function buildConversationKey(
  turn: Readonly<
    Pick<
      DataAgentTurnOptions,
      "workspaceId" | "currentUser" | "sessionId" | "chatGeneration"
    >
  >,
): string {
  const chatPart = JSON.stringify([
    turn.sessionId ?? "",
    turn.chatGeneration,
  ]).slice(1);
  return `${_buildOwnerPrefix(turn)},${chatPart}`;
}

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

/** Whether `turn` is still the active, unstopped, non-stale turn. */
export function isTurnKept(
  options: Readonly<{
    conversation: DataAgentConversation;
    turn: Readonly<DataAgentTurnOptions>;
  }>,
): boolean {
  const { conversation, turn } = options;
  return (
    conversation.turnRef.current === turn &&
    conversation.stoppedTurn !== turn &&
    !turn.abortSignal?.aborted &&
    !turn.isStale?.()
  );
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
  const ownerPrefix = `${_buildOwnerPrefix(turn)},`;
  [...conversations.keys()].forEach((otherKey) => {
    if (
      otherKey !== key &&
      (dropAllInScope || otherKey.startsWith(ownerPrefix))
    ) {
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
  if (options.turn.isStale?.()) {
    return;
  }
  _abortCurrentTurn({ conversation: options.conversation });
  await runUntilAborted({
    signal: options.turn.abortSignal,
    operation: () => {
      return options.activeAsk.catch(() => {
        // The stopped turn reports its own failure.
      });
    },
  });
  options.turn.abortSignal?.throwIfAborted();
}

async function _askAgent(
  conversation: DataAgentConversation,
  text: string,
  askOptions?: DataAgentAskOptions,
): Promise<Awaited<ReturnType<DataAgentConversation["dataAgent"]["ask"]>>> {
  const { abortSignal, progress } = conversation.turnRef.current;
  abortSignal?.throwIfAborted();
  const controller = new AbortController();
  conversation.activeAskController = controller;
  const onAbort = (): void => {
    _abortCurrentTurn({ conversation, reason: abortSignal?.reason });
  };
  abortSignal?.addEventListener("abort", onAbort, { once: true });
  const stopListening = progress
    ? conversation.dataAgent.agent.subscribe(
        createAgentStepListener(progress.report),
      )
    : undefined;
  try {
    return await conversation.dataAgent.ask({
      message: text,
      askOptions,
      signal: controller.signal,
    });
  } finally {
    stopListening?.();
    abortSignal?.removeEventListener("abort", onAbort);
    if (conversation.activeAskController === controller) {
      conversation.activeAskController = undefined;
    }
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
  askOptions?: DataAgentAskOptions,
): Promise<Awaited<ReturnType<typeof _askAgent>>> {
  const transcriptLength = _countTranscriptMessages(conversation);
  try {
    const reply = await _askAgent(conversation, text, askOptions);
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

function _recordLastAsk(
  options: Readonly<{
    conversation: DataAgentConversation;
    turn: Readonly<DataAgentTurnOptions>;
    isKept: boolean;
    previousLength: number;
  }>,
): void {
  const { conversation, turn, isKept, previousLength } = options;
  const reachedAgent = _countTranscriptMessages(conversation) > previousLength;
  if ((isKept || reachedAgent) && conversation.turnRef.current === turn) {
    conversation.lastAsk = createAgentAskRecord({
      apiMessages: turn.apiMessages,
      isKept,
    });
  }
}

function _toStoppedAskError(turn: Readonly<DataAgentTurnOptions>): unknown {
  if (turn.abortSignal?.aborted && turn.abortSignal.reason !== undefined) {
    return turn.abortSignal.reason;
  }
  return new DOMException("The run was stopped.", "AbortError");
}

/**
 * Returns a conversation's reply and whether it belongs to a kept turn.
 * Used by `askConversationDataAgent` to await a settled ask and discard
 * results and failures from stopped or stale turns.
 */
export async function recordConversationAsk<Reply>(
  options: Readonly<RecordConversationAskOptions<Reply>>,
): Promise<{ reply: Reply; isKept: boolean }> {
  const { conversation, turn } = options;
  const previousLength = _countTranscriptMessages(conversation);
  // Publish the ask before awaiting it so successors wait through recording.
  const ask = options.ask().then(
    (reply) => {
      const kept = isTurnKept({ conversation, turn });
      _recordLastAsk({ conversation, turn, isKept: kept, previousLength });
      (kept ? options.onKept : options.onDiscarded)?.();
      return { reply, isKept: kept };
    },
    (error: unknown) => {
      _recordLastAsk({ conversation, turn, isKept: false, previousLength });
      options.onDiscarded?.();
      if (!isTurnKept({ conversation, turn }) && !_isAbortError(error)) {
        throw _toStoppedAskError(turn);
      }
      throw error;
    },
  );
  conversation.activeAsk = ask;
  try {
    return await ask;
  } finally {
    if (conversation.activeAsk === ask) {
      conversation.activeAsk = undefined;
    }
  }
}
