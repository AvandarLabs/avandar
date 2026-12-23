import { ChatAnalyticsPayloads } from "@/components/ChatPanel/useAvandarChatRuntime/ChatAnalyticsPayloads/ChatAnalyticsPayloads";
import {
  createAgentAskRecord,
  getAgentTurnKind,
  hasSkippedAgentTurns,
} from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/getAgentTurnKindHelpers/getAgentTurnKindHelpers";
import { AnalyticsClient } from "@/lib/analytics/AnalyticsClient";
import type { AgentContextBlocks } from "$/agent/mentions/buildAgentContextBlocks";
import type { AgentDashboardBlockData } from "@/components/ChatPanel/ChatThread/AgentDashboardBlockPart/AgentDashboardBlock";
import type { AgentQueryResultData } from "@/components/ChatPanel/ChatThread/AgentQueryResultPart/AgentQueryResult";
import type {
  AgentConversationState,
  DataAgentConversation,
  DataAgentTurnOptions,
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
      conversations.get(otherKey)?.dataAgent.agent.abort();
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
  conversation.dataAgent.agent.abort();
  await activeAsk.catch(() => {
    // The stopped turn reports its own failure.
  });
}

async function _askAgent(
  conversation: DataAgentConversation,
  text: string,
  askOptions?: DataAgentAskOptions,
): Promise<Awaited<ReturnType<DataAgentConversation["dataAgent"]["ask"]>>> {
  const ask = conversation.dataAgent.ask({ message: text, askOptions });
  conversation.activeAsk = ask;
  try {
    return await ask;
  } finally {
    if (conversation.activeAsk === ask) {
      conversation.activeAsk = undefined;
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

async function _getConversation(
  options: Readonly<ConversationLookupOptions>,
): Promise<{ conversation: DataAgentConversation; isNew: boolean }> {
  const { conversations, turn } = options;
  const key = buildConversationKey(turn);
  const existing = conversations.get(key);
  if (existing) {
    return { conversation: existing, isNew: false };
  }
  const conversation = await options.createConversation({ current: turn });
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
  conversation.dataAgent.agent.abort();
  if (conversations.get(key) === conversation) {
    conversations.delete(key);
  }
}

/**
 * Resolves the conversation for this turn, stopping any active run and
 * replacing the conversation when the thread rewound.
 */
export async function resolveTurnConversation(
  options: Readonly<ConversationLookupOptions>,
): Promise<TurnConversation> {
  const { turn } = options;
  const found = await _getConversation(options);
  while (found.conversation.activeAsk) {
    await stopActiveAsk(found.conversation, found.conversation.activeAsk);
  }
  const { lastAsk } = found.conversation;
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
    conversation: found.conversation,
  });
  return { ...(await _getConversation(options)), isRetry: false };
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

/** Runs `ask` and records whether the reply was kept on the conversation. */
export async function recordConversationAsk<Reply>(
  options: Readonly<{
    conversation: DataAgentConversation;
    turn: Readonly<DataAgentTurnOptions>;
    ask: () => Promise<Reply>;
  }>,
): Promise<Reply> {
  const { conversation, turn } = options;
  const record = (isKept: boolean): void => {
    if (conversation.turnRef.current === turn) {
      conversation.lastAsk = createAgentAskRecord({
        apiMessages: turn.apiMessages,
        isKept,
      });
    }
  };
  try {
    const reply = await options.ask();
    record(!turn.isStale?.());
    return reply;
  } catch (error) {
    record(false);
    throw error;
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
  if (
    shownQuery === undefined ||
    turn.isStale?.() ||
    conversation.stoppedTurn === turn ||
    conversation.turnRef.current !== turn
  ) {
    return;
  }
  void AnalyticsClient.logEvent({
    event: "chat.sql_generated",
    workspaceId: turn.workspaceId,
    app: shownQuery.app,
    payload: ChatAnalyticsPayloads.fromSql(shownQuery.sql),
  });
}
