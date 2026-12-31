import { propEq } from "@avandar/utils";
import { ChatMentionToken } from "$/agent/mentions/ChatMentionToken";
import { buildAgentTurnText } from "$/agent/pageContext/buildAgentTurnText";
import { hidePresetDashboardReferences } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/dashboardHistoryReferenceHelpers";
import { makeDataAgentAskOptionsFromTurn } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/dataAgentTurnHelpers/makeDataAgentAskOptionsFromTurn";
import {
  createAgentAskRecord,
  getAgentTurnKind,
} from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/getAgentTurnKindHelpers/getAgentTurnKindHelpers";
import { needsInitialRecap } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/needsInitialRecap";
import {
  hideEarlierDashboardRefs,
  hideEarlierPlaceholders,
} from "@/lib/agent/dataAgent/pagePrivacy/hideEarlierPlaceholders/hideEarlierPlaceholders";
import type { AgentContextBlocks } from "$/agent/mentions/buildAgentContextBlocks";
import type { ChatClientMessage } from "$/models/chat/ChatClientMessage/ChatClientMessage";
import type {
  DataAgentConversation,
  DataAgentTurnOptions,
} from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/dataAgentConversation.types";
import type { TurnConversation } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/dataAgentConversationLifecycle";
import type { AgentTurnInputs } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/dataAgentTurnHelpers/dataAgentTurnHelpers";
import type { DataAgentAskOptions } from "@/lib/agent/dataAgent/createDataAgent/createDataAgent.types";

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
  const latestUserIndex = apiMessages.findLastIndex(propEq("role", "user"));
  return apiMessages.map((message, index) => {
    const valuesHidden = isNewConversation
      ? hideEarlierPlaceholders(message.content)
      : message.content;
    const text =
      isNewConversation && inputs?.shouldNeutralizeEarlierDashboardRefs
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

/** Recaps the thread or any unsent user questions for the agent's ask. */
function _buildConversationPrompt(options: {
  apiMessages: ReadonlyArray<Pick<ChatClientMessage.T, "role" | "content">>;
  lastAsk: DataAgentConversation["lastAsk"];
  initialRecap: boolean;
}): string {
  const { apiMessages, lastAsk, initialRecap } = options;
  if (!initialRecap && lastAsk) {
    const unsentMessages = apiMessages
      .filter(propEq("role", "user"))
      .slice(lastAsk.messageCount);
    if (unsentMessages.length > 1) {
      return _buildPromptText({
        apiMessages: unsentMessages,
        initialRecap: true,
      });
    }
  }
  return _buildPromptText({ apiMessages, initialRecap });
}

/**
 * Keeps the thread as it was before a hosted conversation's first ask, until
 * the agent takes one. A canceled first question then stays out of the next
 * recap. The kept thread is replaced when the chat's thread was rewound or
 * the canceled question has left it.
 */
function _retainInitialPrefix(options: {
  conversation: DataAgentConversation;
  turn: Readonly<DataAgentTurnOptions>;
}): void {
  const { conversation, turn } = options;
  const { apiMessages } = turn;
  const kind = getAgentTurnKind({
    lastAsk: conversation.initialAttempt,
    apiMessages,
  });
  if (conversation.initialRecapPrefix === undefined || kind === "rewound") {
    conversation.initialRecapPrefix = apiMessages
      .slice(0, -1)
      .map((message) => {
        return { ...message };
      });
  }
  conversation.initialAttempt = createAgentAskRecord({
    apiMessages,
    isKept: false,
  });
}

/**
 * The messages this ask is built from. A hosted recap reads the thread kept
 * from before the first ask. A device turn recaps the whole thread, since
 * none of it leaves the device.
 */
function _selectAskMessages(options: {
  conversation: DataAgentConversation;
  turn: Readonly<DataAgentTurnOptions>;
  initialRecap: boolean;
}): readonly ChatClientMessage.T[] {
  const { conversation, turn, initialRecap } = options;
  if (!initialRecap || turn.isOffline) {
    return turn.apiMessages;
  }
  _retainInitialPrefix({ conversation, turn });
  const latest = turn.apiMessages.at(-1);
  return [
    ...(conversation.initialRecapPrefix ?? []),
    ...(latest ? [latest] : []),
  ];
}

type BuildTurnTextOptions = {
  turn: Readonly<DataAgentTurnOptions>;
  inputs: AgentTurnInputs | undefined;
  conversation: DataAgentConversation;
  blocks: AgentContextBlocks;
  apiMessages: readonly ChatClientMessage.T[];
  initialRecap: boolean;
  isRetry: boolean;
};

/** The turn's formatted prompt plus structured user-turn metadata. */
function _buildTurnText(options: BuildTurnTextOptions): {
  text: string;
  askOptions: DataAgentAskOptions;
} {
  const { turn, inputs, conversation, blocks, apiMessages, initialRecap } =
    options;
  const namedMessages = _namedMessages({
    apiMessages,
    inputs,
    isNewConversation: initialRecap,
  });
  const text = buildAgentTurnText({
    message: _buildConversationPrompt({
      apiMessages: namedMessages,
      lastAsk: conversation.lastAsk,
      initialRecap,
    }),
    pageBlock: blocks.pageBlock,
    previousPageBlock: conversation.lastPageBlock,
    attachedBlock: blocks.attachedBlock,
    previousAttachedBlock: conversation.lastAttachedBlock,
    mentionedBlock: blocks.mentionedBlock,
    dashboardCardLines: inputs?.dashboardCardLines,
    hasFreshInventory: inputs?.hasFreshInventory,
    isRetry: options.isRetry,
  });
  return {
    text,
    askOptions: makeDataAgentAskOptionsFromTurn({
      turn,
      inputs,
      rawMessages: apiMessages,
      namedMessages,
      conversation,
      isNew: initialRecap,
    }),
  };
}

/** What a turn's ask sends the agent, and the inputs it was built from. */
export type PreparedConversationAsk = {
  inputs: AgentTurnInputs | undefined;
  blocks: AgentContextBlocks;
  built: { text: string; askOptions: DataAgentAskOptions };
};

/**
 * Builds the text a turn sends the agent from the messages it has not heard
 * and the turn's page, attached, and mentioned blocks. Called by
 * `askConversationDataAgent`.
 */
export function prepareConversationAsk(
  options: Readonly<{
    turn: Readonly<DataAgentTurnOptions>;
    selected: Readonly<TurnConversation>;
    buildTurnInputs:
      | ((
          conversation: DataAgentConversation,
          context?: { isNew: boolean },
        ) => AgentTurnInputs)
      | undefined;
  }>,
): PreparedConversationAsk {
  const { turn, selected } = options;
  const { conversation, isNew, isRetry } = selected;
  const initialRecap = needsInitialRecap({ conversation, isNew });
  const apiMessages = _selectAskMessages({ conversation, turn, initialRecap });
  const inputs = options.buildTurnInputs?.(conversation, {
    isNew: initialRecap,
  });
  const blocks = inputs?.blocks ?? {};
  const built = _buildTurnText({
    turn,
    inputs,
    conversation,
    blocks,
    apiMessages,
    initialRecap,
    isRetry,
  });
  return { inputs, blocks, built };
}
