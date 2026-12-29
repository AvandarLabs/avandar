import { getUnavailableGadgetName } from "$/agent/mentions/AgentGadgetContext";
import { ChatMentionToken } from "$/agent/mentions/ChatMentionToken";
import { ChatViewEvent } from "@/components/ChatPanel/ChatViewEvent/ChatViewEvent";
import { getOfflineLanguageInstructionFromMessages } from "@/components/ChatPanel/conversationLanguage/getOfflineLanguageInstructionFromMessages/getOfflineLanguageInstructionFromMessages";
import {
  DASHBOARD_MENTION_PLACEHOLDER,
  OTHER_MENTION_PLACEHOLDER,
} from "@/lib/agent/dataAgent/offline/classifyOfflineMessageHelpers/classifyOfflineMessageHelpers";
import type { ChatClientMessage } from "$/models/chat/ChatClientMessage/ChatClientMessage";
import type { Gadget } from "$/models/gadgets/Gadget/Gadget";
import type {
  DataAgentConversation,
  DataAgentTurnOptions,
} from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/dataAgentConversation.types";
import type {
  DataAgentAskOptions,
  DataAgentPriorUserTurn,
} from "@/lib/agent/dataAgent/createDataAgent/createDataAgent.types";

type MentionResolverInputs = {
  nameOf: (ref: Gadget.Ref) => string;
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

function _isResolvedDashboardMention(options: {
  ref: Gadget.Ref;
  turn: Readonly<DataAgentTurnOptions>;
  inputs: MentionResolverInputs | undefined;
}): boolean {
  if (options.ref.gadgetType !== "dashboard") {
    return false;
  }
  const { gadgetContext } = options.turn;
  if (gadgetContext) {
    return (
      gadgetContext.contexts?.get(ChatMentionToken.buildRefKey(options.ref))
        ?.kind === "dashboard"
    );
  }
  const name = options.inputs?.nameOf(options.ref) ?? "";
  return name !== "" && name !== getUnavailableGadgetName(options.ref);
}

function _neutralizeMentionsForIntent(options: {
  rawContent: string;
  turn: Readonly<DataAgentTurnOptions>;
  inputs: MentionResolverInputs | undefined;
}): string | undefined {
  const segments = ChatMentionToken.parse(options.rawContent);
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
      if (segment.ref.gadgetType === "map") {
        // Keep the parsed map type solely as an offline intent signal for
        // reconnect guidance even when lookup is unavailable.
        return " a map ";
      }
      if (
        _isResolvedDashboardMention({
          ref: segment.ref,
          turn: options.turn,
          inputs: options.inputs,
        })
      ) {
        return ` ${DASHBOARD_MENTION_PLACEHOLDER} `;
      }
      return ` ${OTHER_MENTION_PLACEHOLDER} `;
    })
    .join("")
    .replace(/\s+/g, " ")
    .trim();
}

function _buildPriorUserTurns(options: {
  turn: Readonly<DataAgentTurnOptions>;
  inputs: MentionResolverInputs | undefined;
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
    const rawContent = options.turn.apiMessages[index]?.content ?? "";
    const intentText = _neutralizeMentionsForIntent({
      rawContent,
      turn: options.turn,
      inputs: options.inputs,
    });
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

type BuildTurnAskOptionsOptions = {
  turn: Readonly<DataAgentTurnOptions>;
  inputs: MentionResolverInputs | undefined;
  apiMessages: ReadonlyArray<Pick<ChatClientMessage.T, "role" | "content">>;
  conversation: DataAgentConversation;
  isNew: boolean;
};

/** Returns ask metadata for one data-agent turn. Called by `_buildTurnText`. */
export function makeDataAgentAskOptionsFromTurn(
  options: Readonly<BuildTurnAskOptionsOptions>,
): DataAgentAskOptions {
  const datasetIds = new Set(
    options.conversation.datasets.map((dataset) => {
      return dataset.id;
    }),
  );
  const latestRawContent = options.turn.apiMessages.at(-1)?.content ?? "";
  const latestUserText = options.apiMessages.at(-1)?.content ?? "";
  const latestIntentText = _neutralizeMentionsForIntent({
    rawContent: latestRawContent,
    turn: options.turn,
    inputs: options.inputs,
  });
  const latestAllowDatasetMention = _allowDatasetMention({
    rawContent: latestRawContent,
    datasetIds,
  });
  const priorUserTurns = options.isNew
    ? _buildPriorUserTurns({
        turn: options.turn,
        inputs: options.inputs,
        namedMessages: options.apiMessages,
        datasetIds,
      })
    : undefined;
  const previousUserText = priorUserTurns?.at(-1)?.text;
  const languageInstruction = options.turn.isOffline
    ? getOfflineLanguageInstructionFromMessages(options.turn.apiMessages)
    : undefined;
  return {
    latestUserText,
    ...(latestIntentText !== undefined ? { latestIntentText } : {}),
    ...(latestAllowDatasetMention ? {} : { latestAllowDatasetMention: false }),
    ...(previousUserText !== undefined ? { previousUserText } : {}),
    ...(priorUserTurns && priorUserTurns.length > 0 ? { priorUserTurns } : {}),
    ...(languageInstruction ? { languageInstruction } : {}),
  };
}
