import { i18n } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import { HostedAnswerText } from "$/agent/HostedAnswerText/HostedAnswerText";
import { ChatMentionToken } from "$/agent/mentions/ChatMentionToken";
import { buildAgentTurnText } from "$/agent/pageContext/buildAgentTurnText";
import { AgentDashboardBlock } from "@/components/ChatPanel/ChatThread/AgentDashboardBlockPart/AgentDashboardBlock";
import { AgentQueryResult } from "@/components/ChatPanel/ChatThread/AgentQueryResultPart/AgentQueryResult";
import { ChatViewEvent } from "@/components/ChatPanel/ChatViewEvent/ChatViewEvent";
import {
  askAndRememberBlocks,
  logShownQuery,
  recordConversationAsk,
  resolveTurnConversation,
  startConversationTurn,
  stopActiveAsk,
} from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/dataAgentConversationLifecycle";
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
import type {
  DataAgentAskOptions,
  DataAgentPriorUserTurn,
} from "@/lib/agent/dataAgent/createDataAgent/createDataAgent.types";
import type { ChatModelRunResult } from "@assistant-ui/react";

/** Re-exported for the chat model adapter, which builds each turn's options. */
export type { DataAgentTurnOptions } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/dataAgentConversation.types";
export { buildConversationKey } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/dataAgentConversationLifecycle";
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
  ) => Promise<DataAgentConversation>;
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
  if (mapPlacement === "added_to_editor") {
    return i18n._(
      msg`Added the map to your dashboard (unsaved). Save the dashboard to keep it.`,
    );
  }
  if (mapPlacement === "card_shown") {
    return i18n._(
      msg`Ready to add the map to your dashboard. Confirm the card below to save it.`,
    );
  }
  if (reply.failure === "map_network_error" || reply.state?.mapNetworkError) {
    return i18n._(
      msg`Could not verify access to this map right now. Check your connection and try again.`,
    );
  }
  if (reply.failure === "map_no_current") {
    return i18n._(
      msg`Open a dashboard or name which dashboard you want to add this map to.`,
    );
  }
  if (reply.failure === "map_target_unavailable") {
    return i18n._(
      msg`Could not find an editable dashboard to add this map to. Open a dashboard or name one you can edit.`,
    );
  }
  if (reply.failure === "map_unavailable" || reply.state?.mapUnavailable) {
    return turn.isOffline
      ? i18n._(
          msg`Saved maps cannot be added while offline. Reconnect to discover or add saved maps.`,
        )
      : i18n._(msg`That map is no longer available in this workspace.`);
  }
  return reply.failure === "chart_not_built"
    ? turn.copy.chartNotBuilt
    : reply.text;
}

function _reportReplyIfKept(options: {
  turn: Readonly<DataAgentTurnOptions>;
  inputs: AgentTurnInputs | undefined;
}): void {
  const { turn, inputs } = options;
  if (!turn.isStale?.()) {
    inputs?.onReplied?.();
  }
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

function _allowDatasetMention(options: {
  rawContent: string;
  datasetIds: ReadonlySet<string>;
}): boolean {
  const mentions = ChatMentionToken.parse(options.rawContent).filter(
    (segment) => {
      return segment.kind === "mention";
    },
  );
  if (mentions.length === 0) {
    return true;
  }
  const [onlyMention] = mentions;
  return (
    mentions.length === 1 &&
    onlyMention?.ref.gadgetType === "dataset" &&
    options.datasetIds.has(onlyMention.ref.gadgetId)
  );
}

function _neutralizeMentionsForIntent(rawContent: string): string | undefined {
  const segments = ChatMentionToken.parse(rawContent);
  if (
    !segments.some((segment) => {
      return segment.kind === "mention";
    })
  ) {
    return undefined;
  }
  return segments
    .map((segment) => {
      if (segment.kind === "text") {
        return segment.text;
      }
      return segment.ref.gadgetType === "map"
        ? " a map "
        : segment.ref.gadgetType === "dashboard"
          ? " a dashboard "
          : " ";
    })
    .join("");
}

function _buildPriorUserTurns(options: {
  rawMessages: ReadonlyArray<Pick<ChatClientMessage.T, "role" | "content">>;
  namedMessages: ReadonlyArray<Pick<ChatClientMessage.T, "role" | "content">>;
  datasetIds: ReadonlySet<string>;
}): DataAgentPriorUserTurn[] {
  const turns: DataAgentPriorUserTurn[] = [];
  options.namedMessages.slice(0, -1).forEach((message, index) => {
    if (
      message.role !== "user" ||
      ChatViewEvent.isViewChangeContent(message.content)
    ) {
      return;
    }
    const rawContent = options.rawMessages[index]?.content ?? "";
    const intentText = _neutralizeMentionsForIntent(rawContent);
    const allowDatasetMention = _allowDatasetMention({
      rawContent,
      datasetIds: options.datasetIds,
    });
    turns.push({
      text: message.content,
      ...(intentText !== undefined ? { intentText } : {}),
      ...(allowDatasetMention ? {} : { allowDatasetMention: false }),
    });
  });
  return turns;
}

function _buildTurnAskOptions(options: {
  turn: Readonly<DataAgentTurnOptions>;
  apiMessages: ReadonlyArray<Pick<ChatClientMessage.T, "role" | "content">>;
  conversation: DataAgentConversation;
  isNew: boolean;
}): DataAgentAskOptions {
  const datasetIds = new Set(
    options.conversation.datasets.map((dataset) => {
      return dataset.id;
    }),
  );
  const latestRawContent = options.turn.apiMessages.at(-1)?.content ?? "";
  const latestUserText = options.apiMessages.at(-1)?.content ?? "";
  const latestIntentText = _neutralizeMentionsForIntent(latestRawContent);
  const latestAllowDatasetMention = _allowDatasetMention({
    rawContent: latestRawContent,
    datasetIds,
  });
  const priorUserTurns = options.isNew
    ? _buildPriorUserTurns({
        rawMessages: options.turn.apiMessages,
        namedMessages: options.apiMessages,
        datasetIds,
      })
    : undefined;
  const previousUserText = priorUserTurns?.at(-1)?.text;
  return {
    latestUserText,
    ...(latestIntentText !== undefined ? { latestIntentText } : {}),
    ...(latestAllowDatasetMention ? {} : { latestAllowDatasetMention: false }),
    ...(previousUserText !== undefined ? { previousUserText } : {}),
    ...(priorUserTurns && priorUserTurns.length > 0 ? { priorUserTurns } : {}),
  };
}

/** The turn's formatted prompt plus structured user-turn metadata. */
function _buildTurnText(options: BuildTurnTextOptions): {
  text: string;
  askOptions: DataAgentAskOptions;
} {
  const { turn, inputs, conversation, blocks, isNew, isRetry } = options;
  const apiMessages = _namedMessages({
    turn,
    inputs,
    isNewConversation: isNew,
  });
  const text = buildAgentTurnText({
    message: _buildPromptText({ apiMessages, isNewAgent: isNew }),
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
    askOptions: _buildTurnAskOptions({
      turn,
      apiMessages,
      conversation,
      isNew,
    }),
  };
}

/**
 * Asks this conversation's agent the turn's message, creating the
 * conversation on its first turn, and returns the reply with any results
 * this turn added to the chat. `conversations` holds one per
 * `${workspaceId}:${chatGeneration}`, so follow-ups see earlier turns.
 */
export async function askConversationDataAgent(
  options: Readonly<AskConversationDataAgentOptions>,
): Promise<ChatModelRunResult> {
  const { turn } = options;
  const { conversation, isNew, isRetry } =
    await resolveTurnConversation(options);
  // Checked again after every wait: another message may have started a run
  // meanwhile. From the last check to the ask, nothing awaits.
  while (conversation.activeAsk) {
    await stopActiveAsk(conversation, conversation.activeAsk);
  }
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
    conversation,
    blocks,
    isNew,
    isRetry,
  });
  const reply = await recordConversationAsk({
    conversation,
    turn,
    ask: () => {
      return askAndRememberBlocks(conversation, blocks, text, askOptions);
    },
  });
  _reportReplyIfKept({ turn, inputs });
  logShownQuery({ conversation, turn });
  return _toRunResult({
    replyText: _replyTextOf({ reply, turn }),
    inputs,
    results,
    dashboardCards,
  });
}
