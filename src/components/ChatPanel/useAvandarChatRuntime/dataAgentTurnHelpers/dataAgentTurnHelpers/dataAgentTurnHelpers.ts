import { i18n } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import { HostedAnswerText } from "$/agent/HostedAnswerText/HostedAnswerText";
import { ChatMentionToken } from "$/agent/mentions/ChatMentionToken";
import { buildAgentTurnText } from "$/agent/pageContext/buildAgentTurnText";
import { AgentDashboardBlock } from "@/components/ChatPanel/ChatThread/AgentDashboardBlockPart/AgentDashboardBlock";
import { AgentQueryResult } from "@/components/ChatPanel/ChatThread/AgentQueryResultPart/AgentQueryResult";
import {
  askAndRememberBlocks,
  buildConversationKey,
  getTurnConversation,
  recordConversationAsk,
  startConversationTurn,
  stopActiveAsk,
  type TurnConversation,
} from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/dataAgentConversationLifecycle";
import { unreadColumnLabelsSentence } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/dataAgentTurnHelpers/copy/unreadColumnLabelsSentence";
import { makeDataAgentAskOptionsFromTurn } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/dataAgentTurnHelpers/makeDataAgentAskOptionsFromTurn";
import { logShownQuery } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/logShownQuery";
import { hideEarlierPlaceholders } from "@/lib/agent/dataAgent/pagePrivacy/hideEarlierPlaceholders/hideEarlierPlaceholders";
import type { AgentContextBlocks } from "$/agent/mentions/buildAgentContextBlocks";
import type { ChatClientMessage } from "$/models/chat/ChatClientMessage/ChatClientMessage";
import type { Gadget } from "$/models/gadgets/Gadget/Gadget";
import type { AgentDashboardBlockData } from "@/components/ChatPanel/ChatThread/AgentDashboardBlockPart/AgentDashboardBlock";
import type { AgentQueryResultData } from "@/components/ChatPanel/ChatThread/AgentQueryResultPart/AgentQueryResult";
import type {
  AgentConversationState,
  DataAgentConversation,
  DataAgentTurnOptions,
} from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/dataAgentConversation.types";
import type { DataAgentAskOptions } from "@/lib/agent/dataAgent/createDataAgent/createDataAgent.types";
import type { ChatModelRunResult } from "@assistant-ui/react";

/** Re-exported for the chat model adapter, which builds each turn's options. */
export type { DataAgentTurnOptions } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/dataAgentConversation.types";
export {
  buildConversationKey,
  getScopedConversations,
} from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/dataAgentConversationLifecycle";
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
  /**
   * An earlier assistant reply as the model reads it in the recap, with
   * the values the vault holds masked. Called after every redaction of the
   * turn. A hosted turn's thread already reads an offline answer as a fixed
   * line. A device turn reads it as the chat shows it.
   */
  maskAssistantText: (text: string) => string;
  /**
   * The agent's reply as the user reads it, with each placeholder a hosted
   * model wrote swapped for the value the vault holds. Set only on a hosted
   * turn. A device turn's model never sees placeholders, so its reply is
   * shown as written. Never send its result to a hosted model.
   */
  unmaskReplyText?: (text: string) => string;
  /** Lines about dashboard cards the user resolved, sent first. */
  dashboardCardLines?: readonly string[];
  /** Runs after a kept reply, to mark those cards heard. */
  onReplied?: () => void;
};

type AskConversationDataAgentOptions = {
  conversations: Map<string, DataAgentConversation>;
  turn: Readonly<DataAgentTurnOptions>;
  /** Runs after this turn is attached to its conversation, before the ask. */
  onConversationReady?: (conversation: DataAgentConversation) => void;
  /**
   * The turn's blocks and mention names, built from the conversation it
   * goes to, whose vault hides personal values in every block's SQL.
   */
  buildTurnInputs?: (conversation: DataAgentConversation) => AgentTurnInputs;
  createConversation: (
    turnRef: AgentConversationState["turnRef"],
  ) => DataAgentConversation;
};

function _buildPromptText(options: {
  apiMessages: ReadonlyArray<Pick<ChatClientMessage.T, "role" | "content">>;
  isNewAgent: boolean;
}): string {
  const { apiMessages, isNewAgent } = options;
  const latest = apiMessages.at(-1)?.content ?? "";
  if (!isNewAgent || apiMessages.length <= 1) {
    return latest;
  }
  const recap = apiMessages
    .slice(0, -1)
    .map((message) => {
      return `${message.role === "user" ? "User" : "Assistant"}: ${message.content}`;
    })
    .join("\n");
  return `Earlier in this conversation:\n${recap}\n\n${latest}`;
}

function _namedMessages(options: {
  turn: Readonly<DataAgentTurnOptions>;
  inputs: AgentTurnInputs | undefined;
  isNewConversation: boolean;
}): ReadonlyArray<Pick<ChatClientMessage.T, "role" | "content">> {
  const { turn, inputs, isNewConversation } = options;
  if (!inputs) {
    return turn.apiMessages;
  }
  const readText = (text: string): string => {
    return isNewConversation ? hideEarlierPlaceholders(text) : text;
  };
  return turn.apiMessages.map((message) => {
    return message.role === "user"
      ? {
          role: message.role,
          content: ChatMentionToken.toModelText(
            readText(message.content),
            inputs.nameOf,
          ),
        }
      : {
          role: message.role,
          content: inputs.maskAssistantText(readText(message.content)),
        };
  });
}

function _toRunResult(
  options: Readonly<{
    /** The reply as the model wrote it, placeholders included. */
    replyText: string;
    inputs: AgentTurnInputs | undefined;
    results: readonly AgentQueryResultData[];
    dashboardCards: readonly AgentDashboardBlockData[];
  }>,
): ChatModelRunResult {
  const { replyText, inputs } = options;
  const shownText = inputs?.unmaskReplyText?.(replyText) ?? replyText;
  return {
    content: [
      { type: "text", text: shownText },
      ...options.results.map(AgentQueryResult.toDataPart),
      ...options.dashboardCards.map(AgentDashboardBlock.toDataPart),
    ],
    ...(shownText === replyText
      ? {}
      : { metadata: HostedAnswerText.toMetadata(replyText) }),
  };
}

function _replyTextOf(options: {
  reply: Awaited<ReturnType<DataAgentConversation["dataAgent"]["ask"]>>;
  turn: Readonly<DataAgentTurnOptions>;
}): string {
  const { reply, turn } = options;
  const mapPlacement = reply.state?.dashboardBlock?.mapPlacement;
  return mapPlacement === "added_to_editor"
    ? i18n._(
        msg`Added the map to your dashboard (unsaved). Save the dashboard to keep it.`,
      )
    : mapPlacement === "card_shown"
      ? i18n._(
          msg`Ready to add the map to your dashboard. Confirm the card below to save it.`,
        )
      : reply.failure === "map_network_error" || reply.state?.mapNetworkError
        ? i18n._(
            msg`Could not verify access to this map right now. Check your connection and try again.`,
          )
        : reply.failure === "map_no_current"
          ? i18n._(
              msg`Open a dashboard or name which dashboard you want to add this map to.`,
            )
          : reply.failure === "map_target_unavailable"
            ? i18n._(
                msg`Could not find an editable dashboard to add this map to. Open a dashboard or name one you can edit.`,
              )
            : reply.failure === "map_unavailable" || reply.state?.mapUnavailable
              ? turn.isOffline
                ? i18n._(
                    msg`Saved maps cannot be added while offline. Reconnect to discover or add saved maps.`,
                  )
                : i18n._(
                    msg`That map is no longer available in this workspace.`,
                  )
              : reply.failure === "chart_not_built"
                ? turn.copy.chartNotBuilt
                : reply.text;
}

/** The reply as the chat shows it, with the values an unread query uses. */
function _makeFullReplyText(
  options: Parameters<typeof _replyTextOf>[0],
): string {
  const replyText = _replyTextOf(options);
  const assumptions = (options.reply.state?.unreadLabelUse ?? []).map(
    unreadColumnLabelsSentence,
  );
  return [replyText, ...assumptions]
    .filter((text) => {
      return text !== "";
    })
    .join("\n\n");
}

/** Inputs for `_buildTurnText`. */
type BuildTurnTextOptions = {
  turn: Readonly<DataAgentTurnOptions>;
  inputs: AgentTurnInputs | undefined;
  conversation: DataAgentConversation;
  blocks: AgentContextBlocks;
  isNew: boolean;
  isRetry: boolean;
};

/** Recaps the thread or any unsent user questions for the agent's ask. */
function _buildConversationPrompt(options: {
  apiMessages: ReadonlyArray<Pick<ChatClientMessage.T, "role" | "content">>;
  lastAsk: DataAgentConversation["lastAsk"];
  shouldRecapThread: boolean;
}): string {
  const { apiMessages, lastAsk, shouldRecapThread } = options;
  if (!shouldRecapThread && lastAsk) {
    const unsentMessages = apiMessages
      .filter((message) => {
        return message.role === "user";
      })
      .slice(lastAsk.messageCount);
    if (unsentMessages.length > 1) {
      return _buildPromptText({
        apiMessages: unsentMessages,
        isNewAgent: true,
      });
    }
  }
  return _buildPromptText({ apiMessages, isNewAgent: shouldRecapThread });
}

/** The turn's formatted prompt plus structured user-turn metadata. */
function _buildTurnText(options: BuildTurnTextOptions): {
  text: string;
  askOptions: DataAgentAskOptions;
} {
  const { turn, inputs, conversation, blocks, isNew, isRetry } = options;
  const { lastAsk } = conversation;
  const shouldRecapThread = isNew || lastAsk === undefined;
  const apiMessages = _namedMessages({
    turn,
    inputs,
    isNewConversation: shouldRecapThread,
  });
  const text = buildAgentTurnText({
    message: _buildConversationPrompt({
      apiMessages,
      lastAsk,
      shouldRecapThread,
    }),
    pageBlock: blocks.pageBlock,
    previousPageBlock: conversation.lastPageBlock,
    attachedBlock: blocks.attachedBlock,
    previousAttachedBlock: conversation.lastAttachedBlock,
    mentionedBlock: blocks.mentionedBlock,
    dashboardCardLines: inputs?.dashboardCardLines,
    isRetry,
  });
  return {
    text,
    askOptions: makeDataAgentAskOptionsFromTurn({
      turn,
      inputs,
      apiMessages,
      conversation,
      isNew: shouldRecapThread,
    }),
  };
}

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

async function _askTurnConversation({
  options,
  selected,
}: {
  options: Readonly<AskConversationDataAgentOptions>;
  selected: Readonly<TurnConversation>;
}): Promise<ChatModelRunResult> {
  const { turn } = options;
  const { conversation } = selected;
  const { results, dashboardCards } = startConversationTurn({
    conversation,
    turn,
  });
  options.onConversationReady?.(conversation);
  const inputs = options.buildTurnInputs?.(conversation);
  const blocks = inputs?.blocks ?? {};
  const { text, askOptions } = _buildTurnText({
    turn,
    inputs,
    blocks,
    ...selected,
  });
  const outcome = await recordConversationAsk({
    conversation,
    turn,
    ask: () => {
      return askAndRememberBlocks(conversation, blocks, text, askOptions);
    },
    onKept: () => {
      inputs?.onReplied?.();
      logShownQuery({ conversation, turn });
    },
    onDiscarded: () => {
      _discardTurnResults({ conversation, turn, results });
    },
  });
  return outcome.isKept
    ? _toRunResult({
        replyText: _makeFullReplyText({ reply: outcome.reply, turn }),
        inputs,
        results,
        dashboardCards,
      })
    : { content: [] };
}

/**
 * Asks this conversation's agent the turn's message, creating the
 * conversation on its first turn, and returns the reply with any results
 * this turn added to the chat. `conversations` is keyed by
 * `buildConversationKey`, so follow-ups see earlier turns without colliding
 * across users or sessions. Aborting the turn's `abortSignal` stops its run.
 * A turn aborted before its run starts rejects with the abort reason; a stale
 * turn returns an empty result without stopping or evicting the active chat.
 */
export async function askConversationDataAgent(
  options: Readonly<AskConversationDataAgentOptions>,
): Promise<ChatModelRunResult> {
  const { conversations, turn } = options;
  turn.abortSignal?.throwIfAborted();
  if (turn.isStale?.()) {
    return { content: [] };
  }
  const key = buildConversationKey(turn);
  let current = conversations.get(key);
  while (current?.activeAsk) {
    await stopActiveAsk({
      conversation: current,
      activeAsk: current.activeAsk,
      turn,
    });
    if (turn.isStale?.()) {
      return { content: [] };
    }
    current = conversations.get(key);
  }
  turn.abortSignal?.throwIfAborted();
  if (turn.isStale?.()) {
    return { content: [] };
  }
  // Claim the current conversation in the same stack as the last idle check.
  return _askTurnConversation({
    options,
    selected: getTurnConversation(options),
  });
}
