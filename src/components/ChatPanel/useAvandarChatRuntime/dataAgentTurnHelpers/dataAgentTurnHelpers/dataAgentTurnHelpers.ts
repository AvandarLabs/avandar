import { askAndRememberBlocks } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/askAndRememberBlocks";
import {
  claimConversationTurn,
  getTurnConversation,
  startConversationTurn,
  stopEarlierAsk,
  type TurnConversation,
} from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/dataAgentConversationLifecycle";
import { prepareConversationAsk } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/dataAgentTurnHelpers/prepareConversationAsk";
import { logShownQuery } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/logShownQuery";
import { makeDataAgentRunResultFromReply } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/makeDataAgentRunResultFromReply";
import { recordConversationAsk } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/recordConversationAsk";
import type { AgentContextBlocks } from "$/agent/mentions/buildAgentContextBlocks";
import type { Gadget } from "$/models/gadgets/Gadget/Gadget";
import type { AgentQueryResultData } from "@/components/ChatPanel/ChatThread/AgentQueryResultPart/AgentQueryResult";
import type {
  AgentConversationState,
  DataAgentConversation,
  DataAgentTurnOptions,
} from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/dataAgentConversation.types";
import type { TurnOwnershipClaim } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/TurnOwnershipTracker";
import type { ChatModelRunResult } from "@assistant-ui/react";

/** Re-exported for the chat model adapter, which builds each turn's options. */
export type { DataAgentTurnOptions } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/dataAgentConversation.types";
export { buildConversationKey } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/conversationKeyHelpers";
export { getScopedConversations } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/dataAgentConversationLifecycle";
export {
  createExplorerShowQuery,
  getTurnQuestionLabel,
  loadDataAgentDatasets,
} from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/explorerQueryAndDatasets";

/** What one turn adds before the message, built from its conversation. */
export type AgentTurnInputs = {
  blocks: AgentContextBlocks;
  /** How the model hears each mention, masked with the vault. */
  nameOf: (ref: Gadget.Ref) => string;
  /** Names earlier mentions for reading without activating write targets. */
  historyNameOf?: (ref: Gadget.Ref) => string;
  /**
   * An earlier assistant reply as the model reads it in the recap, with
   * the values the vault holds masked. Called after every redaction of the
   * turn. A hosted turn's thread already reads an offline answer as a fixed
   * line. A device turn reads it as the chat shows it.
   */
  maskAssistantText: (text: string) => string;
  /** Hosted-only retirement of dashboard references in cold stored history. */
  shouldNeutralizeEarlierDashboardRefs?: boolean;
  /**
   * The agent's reply as the user reads it, with each placeholder a hosted
   * model wrote swapped for the value the vault holds. Set only on a hosted
   * turn. A device turn's model never sees placeholders, so its reply is
   * shown as written. Never send its result to a hosted model.
   */
  unmaskReplyText?: (text: string) => string;
  /** Lines about dashboard cards the user resolved, sent first. */
  dashboardCardLines?: readonly string[];
  /** True when the page block carries a fresh dashboard inventory. */
  hasFreshInventory?: boolean;
  /** Runs after a kept reply, to mark those cards heard. */
  onReplied?: () => void;
};

/**
 * What a turn returns when the user stops it after its question was sent to
 * the model. The agent forgets that question, and the canceled status keeps
 * the exchange out of later recaps. A turn stopped earlier has no such
 * status, so the next question still brings its question along.
 */
const STOPPED_ASK_RESULT = {
  content: [],
  status: { type: "incomplete", reason: "cancelled" },
} as const satisfies ChatModelRunResult;

type AskConversationDataAgentOptions = {
  conversations: Map<string, DataAgentConversation>;
  turn: Readonly<DataAgentTurnOptions>;
  /** The claim the runner took before its setup, if it took one. */
  preclaimed?: TurnOwnershipClaim;
  /** Runs after this turn is attached to its conversation, before the ask. */
  onConversationReady?: (conversation: DataAgentConversation) => void;
  /**
   * The turn's blocks and mention names, built from the conversation it
   * goes to, whose vault hides personal values in every block's SQL.
   */
  buildTurnInputs?: (
    conversation: DataAgentConversation,
    context?: { isNew: boolean },
  ) => AgentTurnInputs;
  createConversation: (
    turnRef: AgentConversationState["turnRef"],
  ) => DataAgentConversation;
};

function _discardTurnResults(
  options: Readonly<{
    conversation: DataAgentConversation;
    turn: Readonly<DataAgentTurnOptions>;
    results: AgentQueryResultData[];
  }>,
): void {
  const { conversation, turn, results } = options;
  const resultsIndex = conversation.resultsByTurn.indexOf(results);
  if (resultsIndex >= 0) {
    conversation.resultsByTurn.splice(resultsIndex, 1);
  }
  if (conversation.turnRef.current === turn) {
    conversation.lastShownQuery = undefined;
  }
}

type AskTurnOptions = Readonly<{
  askOptions: Readonly<AskConversationDataAgentOptions>;
  selected: Readonly<TurnConversation>;
}>;

/** Asks the agent. Returns undefined when the turn did not keep its reply. */
async function _askTurnConversation(
  options: AskTurnOptions & { onQuestionSent: () => void },
): Promise<ChatModelRunResult | undefined> {
  const { askOptions, selected, onQuestionSent } = options;
  const { turn } = askOptions;
  const { conversation } = selected;
  const turnState = startConversationTurn({ conversation, turn });
  askOptions.onConversationReady?.(conversation);
  const { inputs, blocks, built } = prepareConversationAsk({
    turn,
    selected,
    buildTurnInputs: askOptions.buildTurnInputs,
  });
  const outcome = await recordConversationAsk({
    conversation,
    turn,
    ask: (signal) => {
      return askAndRememberBlocks({
        conversation,
        blocks,
        signal,
        onQuestionSent,
        ...built,
      });
    },
    onKept: () => {
      inputs?.onReplied?.();
      logShownQuery({ conversation, turn });
    },
    onDiscarded: () => {
      _discardTurnResults({ conversation, turn, results: turnState.results });
    },
  });
  return outcome.isKept
    ? makeDataAgentRunResultFromReply({
        reply: outcome.reply,
        turn,
        inputs,
        ...turnState,
      })
    : undefined;
}

/**
 * Asks the agent, and returns `STOPPED_ASK_RESULT` when the user stopped the
 * turn after the model had its question.
 */
async function _askUntilStopped(
  options: AskTurnOptions,
): Promise<ChatModelRunResult> {
  const { turn } = options.askOptions;
  let isQuestionSent = false;
  const isStoppedAfterSending = (): boolean => {
    return isQuestionSent && Boolean(turn.abortSignal?.aborted);
  };
  try {
    const result = await _askTurnConversation({
      ...options,
      onQuestionSent: () => {
        isQuestionSent = true;
        turn.onQuestionSent?.();
      },
    });
    return (
      result ?? (isStoppedAfterSending() ? STOPPED_ASK_RESULT : { content: [] })
    );
  } catch (error) {
    if (isStoppedAfterSending()) {
      return STOPPED_ASK_RESULT;
    }
    throw error;
  }
}

/**
 * Asks this conversation's agent the turn's message, creating the
 * conversation on its first turn, and returns the reply with any results
 * this turn added to the chat. `conversations` is keyed by
 * `buildConversationKey`, so follow-ups see earlier turns without colliding
 * across users or sessions. Aborting the turn's `abortSignal` stops its run,
 * which then returns an empty result, with a canceled status when the model
 * had the question. A turn aborted before its run starts, or while an offline
 * question is prepared, rejects with the abort reason. A turn that is stale,
 * or that a newer turn overtook, returns an empty result without stopping or
 * evicting the newer one's chat.
 */
export async function askConversationDataAgent(
  options: Readonly<AskConversationDataAgentOptions>,
): Promise<ChatModelRunResult> {
  const { turn } = options;
  turn.abortSignal?.throwIfAborted();
  if (turn.isStale?.()) {
    return { content: [] };
  }
  const isOwner = claimConversationTurn(options);
  let earlierAsk = isOwner?.() ? stopEarlierAsk(options) : undefined;
  while (earlierAsk) {
    await earlierAsk;
    earlierAsk = isOwner?.() ? stopEarlierAsk(options) : undefined;
  }
  turn.abortSignal?.throwIfAborted();
  if (!isOwner?.()) {
    return { content: [] };
  }
  // Take the conversation in the same stack as the last ownership check.
  return _askUntilStopped({
    askOptions: options,
    selected: getTurnConversation(options),
  });
}
