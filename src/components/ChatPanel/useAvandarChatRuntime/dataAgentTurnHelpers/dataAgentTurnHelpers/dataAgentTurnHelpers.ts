import { ChatMentionToken } from "$/agent/mentions/ChatMentionToken";
import { buildAgentTurnText } from "$/agent/pageContext/buildAgentTurnText";
import { buildDataAgentRunResult } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/buildDataAgentRunResult";
import { needsInitialRecap } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/conversationRecapState";
import { hidePresetDashboardReferences } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/dashboardHistoryReferenceHelpers";
import {
  askAndRememberBlocks,
  isTurnKept,
  logShownQuery,
  recordConversationAsk,
  resolveTurnConversation,
  startConversationTurn,
  stopActiveAsk,
} from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/dataAgentConversationLifecycle";
import {
  hideEarlierDashboardRefs,
  hideEarlierPlaceholders,
} from "@/lib/agent/dataAgent/pagePrivacy/hideEarlierPlaceholders/hideEarlierPlaceholders";
import type { AgentContextBlocks } from "$/agent/mentions/buildAgentContextBlocks";
import type { ChatClientMessage } from "$/models/chat/ChatClientMessage/ChatClientMessage";
import type { Gadget } from "$/models/gadgets/Gadget/Gadget";
import type {
  AgentConversationState,
  DataAgentConversation,
  DataAgentTurnOptions,
} from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/dataAgentConversation.types";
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
  neutralizeEarlierDashboardRefs?: boolean;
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

type AskConversationDataAgentOptions = {
  conversations: Map<string, DataAgentConversation>;
  turn: Readonly<DataAgentTurnOptions>;
  preclaimed?: { key: string; seq: number };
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
  ) => Promise<DataAgentConversation>;
};

function _buildPromptText(options: {
  apiMessages: ReadonlyArray<Pick<ChatClientMessage.T, "role" | "content">>;
  initialRecap: boolean;
}): string {
  const { apiMessages, initialRecap } = options;
  const latest = apiMessages.at(-1)?.content ?? "";
  if (!initialRecap || apiMessages.length <= 1) {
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
  apiMessages: readonly ChatClientMessage.T[];
  inputs: AgentTurnInputs | undefined;
  isNewConversation: boolean;
}): ReadonlyArray<Pick<ChatClientMessage.T, "role" | "content">> {
  const { apiMessages, inputs, isNewConversation } = options;
  const latestUserIndex = apiMessages.findLastIndex((message) => {
    return message.role === "user";
  });
  return apiMessages.map((message, index) => {
    const valuesHidden = isNewConversation
      ? hideEarlierPlaceholders(message.content)
      : message.content;
    const text =
      isNewConversation && inputs?.neutralizeEarlierDashboardRefs
        ? index < latestUserIndex
          ? hideEarlierDashboardRefs(valuesHidden)
          : index === latestUserIndex
            ? hidePresetDashboardReferences(valuesHidden)
            : valuesHidden
        : valuesHidden;
    if (!inputs) {
      return { role: message.role, content: text };
    }
    return message.role === "user"
      ? {
          role: message.role,
          content: ChatMentionToken.toModelText(
            text,
            index === latestUserIndex
              ? inputs.nameOf
              : (inputs.historyNameOf ?? inputs.nameOf),
          ),
        }
      : {
          role: message.role,
          content: inputs.maskAssistantText(text),
        };
  });
}

function _createAbortError(): Error {
  const error = new Error("Aborted");
  error.name = "AbortError";
  return error;
}

function _throwIfAborted(turn: Readonly<DataAgentTurnOptions>): void {
  if (turn.abortSignal?.aborted) {
    throw _createAbortError();
  }
}

function _reportReplyIfKept(options: {
  conversation: DataAgentConversation;
  turn: Readonly<DataAgentTurnOptions>;
  inputs: AgentTurnInputs | undefined;
}): void {
  const { conversation, turn, inputs } = options;
  if (isTurnKept({ conversation, turn })) {
    inputs?.onReplied?.();
  }
}

/** Inputs for `_buildTurnText`. */
type BuildTurnTextOptions = {
  turn: Readonly<DataAgentTurnOptions>;
  inputs: AgentTurnInputs | undefined;
  conversation: DataAgentConversation;
  blocks: AgentContextBlocks;
  initialRecap: boolean;
  isRetry: boolean;
};

/** The turn's text and latest question for the agent. */
function _buildTurnText(options: BuildTurnTextOptions): {
  text: string;
  latestQuestion: string;
} {
  const { turn, inputs, conversation, blocks, initialRecap, isRetry } = options;
  const latest = turn.apiMessages.at(-1);
  const apiMessages = initialRecap
    ? [...(conversation.initialRecapPrefix ?? []), ...(latest ? [latest] : [])]
    : turn.apiMessages;
  const messages = _namedMessages({
    apiMessages,
    inputs,
    isNewConversation: initialRecap,
  });
  const latestQuestion = messages.at(-1)?.content ?? "";
  const text = buildAgentTurnText({
    message: _buildPromptText({
      apiMessages: messages,
      initialRecap,
    }),
    pageBlock: blocks.pageBlock,
    previousPageBlock: conversation.lastPageBlock,
    attachedBlock: blocks.attachedBlock,
    previousAttachedBlock: conversation.lastAttachedBlock,
    mentionedBlock: blocks.mentionedBlock,
    dashboardCardLines: inputs?.dashboardCardLines,
    hasFreshInventory: inputs?.hasFreshInventory,
    isRetry,
  });
  return { text, latestQuestion };
}

function _wasTurnSuperseded(options: {
  conversation: DataAgentConversation;
  turn: Readonly<DataAgentTurnOptions>;
  isOwner: () => boolean;
}): boolean {
  const { conversation, turn } = options;
  return (
    Boolean(turn.turnCancelSignal?.aborted) ||
    !options.isOwner() ||
    conversation.stoppedTurn === turn ||
    conversation.turnRef.current !== turn
  );
}

async function _stopAnyActiveAsk(options: {
  conversation: DataAgentConversation;
  turn: Readonly<DataAgentTurnOptions>;
  isOwner: () => boolean;
}): Promise<boolean> {
  while (options.conversation.activeAsk) {
    if (!options.isOwner()) {
      return false;
    }
    await stopActiveAsk(options.conversation, options.conversation.activeAsk);
    _throwIfAborted(options.turn);
  }
  return options.isOwner();
}

type RunOwnedConversationOptions = {
  askOptions: Readonly<AskConversationDataAgentOptions>;
  conversation: DataAgentConversation;
  isNew: boolean;
  isRetry: boolean;
  isOwner: () => boolean;
};

function _askWithBlocks(options: {
  conversation: DataAgentConversation;
  turn: Readonly<DataAgentTurnOptions>;
  blocks: AgentContextBlocks;
  built: ReturnType<typeof _buildTurnText>;
}): ReturnType<typeof askAndRememberBlocks> {
  const { conversation, turn, blocks, built } = options;
  return recordConversationAsk({
    conversation,
    turn,
    ask: (signal) => {
      return askAndRememberBlocks(
        conversation,
        blocks,
        built.text,
        signal,
        built.latestQuestion,
      );
    },
  });
}

function _retainInitialPrefix(options: {
  conversation: DataAgentConversation;
  turn: Readonly<DataAgentTurnOptions>;
  initialRecap: boolean;
}): void {
  const { conversation, turn, initialRecap } = options;
  if (initialRecap) {
    conversation.initialRecapPrefix ??= turn.apiMessages
      .slice(0, -1)
      .map((message) => {
        return { ...message };
      });
  }

}

function _prepareConversationAsk(options: RunOwnedConversationOptions): {
  inputs: AgentTurnInputs | undefined;
  blocks: AgentContextBlocks;
  built: ReturnType<typeof _buildTurnText>;
} {
  const { askOptions, conversation, isNew, isRetry } = options;
  const { turn } = askOptions;
  const initialRecap = needsInitialRecap({ conversation, isNew });
  _retainInitialPrefix({ conversation, turn, initialRecap });
  const inputs = askOptions.buildTurnInputs?.(conversation, {
    isNew: initialRecap,
  });
  const blocks = inputs?.blocks ?? {};
  const built = _buildTurnText({
    turn,
    inputs,
    conversation,
    blocks,
    initialRecap,
    isRetry,
  });
  return { inputs, blocks, built };
}

async function _runOwnedConversationTurn(
  options: RunOwnedConversationOptions,
): Promise<ChatModelRunResult> {
  const { askOptions, conversation } = options;
  const { turn } = askOptions;
  if (!options.isOwner()) {
    return { content: [] };
  }
  const turnState = startConversationTurn({ conversation, turn });
  askOptions.onConversationReady?.(conversation);
  const { inputs, blocks, built } = _prepareConversationAsk(options);
  const reply = await _askWithBlocks({
    conversation,
    turn,
    blocks,
    built,
  });
  _throwIfAborted(turn);
  if (_wasTurnSuperseded({ conversation, turn, isOwner: options.isOwner })) {
    return { content: [] };
  }
  _reportReplyIfKept({ conversation, turn, inputs });
  logShownQuery({ conversation, turn });
  return buildDataAgentRunResult({
    reply,
    turn,
    inputs,
    ...turnState,
  });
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
  _throwIfAborted(turn);
  if (turn.isStale?.()) {
    return { content: [] };
  }
  const { conversation, isNew, isRetry, owned, isOwner } =
    await resolveTurnConversation(options);
  _throwIfAborted(turn);
  if (!owned || !isOwner()) {
    return { content: [] };
  }
  if (conversation.activeAsk) {
    const keptOwnership = await _stopAnyActiveAsk({
      conversation,
      turn,
      isOwner,
    });
    if (!keptOwnership) {
      return { content: [] };
    }
  }
  return _runOwnedConversationTurn({
    askOptions: options,
    conversation,
    isNew,
    isRetry,
    isOwner,
  });
}
