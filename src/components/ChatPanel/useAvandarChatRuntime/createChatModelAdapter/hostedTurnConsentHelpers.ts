import { Model } from "@avandar/models";
import { propEq } from "@avandar/utils";
import { HostedUserMessage } from "$/agent/HostedUserMessage/HostedUserMessage";
import { getGadgetTypeName } from "$/agent/mentions/AgentGadgetContext";
import { ChatMentionToken } from "$/agent/mentions/ChatMentionToken";
import { CaseDesignKickoff } from "@/components/ChatPanel/CaseDesignKickoff/CaseDesignKickoff";
import { ChatViewEvent } from "@/components/ChatPanel/ChatViewEvent/ChatViewEvent";
import { DiscoveryContinuationMessage } from "@/components/ChatPanel/DiscoveryContinuationMessage/DiscoveryContinuationMessage";
import {
  buildLocalGadgetName,
  toHostedChatMessages,
  toLocalModelMessages,
} from "@/components/ChatPanel/useAvandarChatRuntime/agentMentions/loadTurnGadgetContext";
import { extractText } from "@/components/ChatPanel/useAvandarChatRuntime/chatRuntimeTurnHelpers";
import {
  getHostedAssistantContentFromThreadMessage,
  getUserModelContentFromThreadMessage,
  type ThreadMessages,
  type TurnMessages,
} from "@/components/ChatPanel/useAvandarChatRuntime/createChatModelAdapter/prepareTurnMessages";
import { getLastQuestionFromMessages } from "@/components/ChatPanel/useAvandarChatRuntime/getLastQuestionFromMessages/getLastQuestionFromMessages";
import { shouldSkipUserMessageConsent } from "@/components/ChatPanel/useAvandarChatRuntime/shouldSkipUserMessageConsent/shouldSkipUserMessageConsent";
import { detectBias } from "@/components/privacy/privacy-helpers/detectBias/detectBias";
import type {
  FilteredHostedThreadEntry,
  HostedUserMessageDecision,
} from "$/agent/HostedUserMessage/HostedUserMessage";
import type { ChatClientMessage } from "$/models/chat/ChatClientMessage/ChatClientMessage";
import type { AgentTurnGadgetContext } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/dataAgentConversation.types";

type MessageMetadata = Readonly<{ custom?: Record<string, unknown> }>;

type BuildFilteredHostedMessagesOptions = {
  messages: ThreadMessages;
  turnMessages: TurnMessages;
  isAgentTurn: boolean;
  latestUserIndex: number;
  latestDecision: HostedUserMessageDecision | undefined;
  latestLocalText: string | undefined;
};

function _toConsentText(
  options: Readonly<{
    message: ThreadMessages[number];
    rawText: string;
    gadgetContext: AgentTurnGadgetContext | undefined;
    isAgentTurn: boolean;
  }>,
): string {
  const { message, rawText, gadgetContext, isAgentTurn } = options;
  if (!rawText) {
    return "";
  }
  const modelText = getUserModelContentFromThreadMessage({
    metadata: message.metadata,
    content: rawText,
  });
  return ChatMentionToken.toModelText(
    modelText,
    isAgentTurn ? buildLocalGadgetName(gadgetContext) : getGadgetTypeName,
  );
}

function _replaceLastUserContent(
  options: Readonly<{
    messages: readonly ChatClientMessage.T[];
    content: string;
  }>,
): ChatClientMessage.T[] {
  const lastIndex = options.messages.findLastIndex(propEq("role", "user"));
  return lastIndex < 0
    ? [...options.messages]
    : options.messages.map((message, index) => {
        return index === lastIndex
          ? { ...message, content: options.content }
          : message;
      });
}

function _toFilteredApiMessages(
  kept: ReadonlyArray<FilteredHostedThreadEntry<ThreadMessages[number]>>,
): ChatClientMessage.T[] {
  return kept.flatMap((entry): ChatClientMessage.T[] => {
    if (!entry.text) {
      return [];
    }
    if (entry.message.role === "assistant") {
      return [
        Model.make("ChatClientMessage", {
          role: "assistant" as const,
          content: getHostedAssistantContentFromThreadMessage({
            metadata: entry.message.metadata,
            text: entry.text,
          }),
        }),
      ];
    }
    if (entry.message.role === "user") {
      const content = entry.isRewritten
        ? entry.text
        : getUserModelContentFromThreadMessage({
            metadata: entry.message.metadata,
            content: entry.text,
          });
      return [Model.make("ChatClientMessage", { role: "user", content })];
    }
    return [
      Model.make("ChatClientMessage", { role: "system", content: entry.text }),
    ];
  });
}

/**
 * Returns whether `content` requires cross-boundary consent before it may be
 * included in any hosted model payload.
 */
export function doesUserMessageNeedConsent(
  options: Readonly<{ metadata?: MessageMetadata; content: string }>,
): boolean {
  const { metadata, content } = options;
  const isExempt =
    ChatViewEvent.isInternal(metadata) ||
    CaseDesignKickoff.isInternal(metadata) ||
    DiscoveryContinuationMessage.isInternal(metadata) ||
    shouldSkipUserMessageConsent(content);
  return !isExempt && detectBias(content).hits.length > 0;
}

/**
 * Replaces any local `@"Name"` mention written from `originalTokenText`'s
 * gadget refs back with its raw `ChatMentionToken`, so an agent-path rewrite
 * preserves token masking instead of baking in a real gadget name.
 */
export function restoreMentionTokensFromLocalText(
  options: Readonly<{
    text: string;
    originalTokenText: string;
    gadgetContext: AgentTurnGadgetContext | undefined;
  }>,
): string {
  const { originalTokenText, gadgetContext } = options;
  const refs = ChatMentionToken.refsFromText(originalTokenText);
  if (refs.length === 0) {
    return options.text;
  }
  const nameOf = buildLocalGadgetName(gadgetContext);
  const replacements = new Map<string, string>();
  refs.forEach((ref) => {
    const token = ChatMentionToken.buildToken(ref);
    const localMention = ChatMentionToken.toModelText(token, nameOf);
    if (localMention !== token && !replacements.has(localMention)) {
      replacements.set(localMention, token);
    }
  });
  return [...replacements.entries()]
    .sort(([left], [right]) => {
      return right.length - left.length;
    })
    .reduce((current, [localMention, token]) => {
      return current.replaceAll(localMention, token);
    }, options.text);
}

/**
 * Single client-side consent boundary for hosted thread payloads: drops denied
 * turns and unmarked consent-required user turns (with their paired assistant
 * messages) and substitutes approved suggestion text.
 */
export function filterHostedTurnMessages<
  Message extends Readonly<{ role: string; metadata?: MessageMetadata }>,
>(
  options: Readonly<{
    messages: readonly Message[];
    getText: (message: Message, index: number) => string;
    getConsentText: (message: Message, text: string, index: number) => string;
    latestUser?: Readonly<{
      index: number;
      decision?: HostedUserMessageDecision;
    }>;
  }>,
): Array<FilteredHostedThreadEntry<Message>> {
  return HostedUserMessage.filterMessages({
    messages: options.messages,
    getText: options.getText,
    latestUser: options.latestUser,
    needsConsent: ({ message, text, index }) => {
      const content = options.getConsentText(message, text, index);
      return (
        content.length > 0 &&
        doesUserMessageNeedConsent({ metadata: message.metadata, content })
      );
    },
  });
}

/**
 * Returns the latest non-empty user message from `messages` together with its
 * model-token text and the consent-check text for the active reply path.
 */
export function getLatestUserMessageForConsent(
  options: Readonly<{
    messages: ThreadMessages;
    gadgetContext: AgentTurnGadgetContext | undefined;
    isAgentTurn: boolean;
  }>,
):
  | {
      index: number;
      metadata: ThreadMessages[number]["metadata"];
      modelText: string;
      consentMessage: ChatClientMessage.T;
    }
  | undefined {
  const { messages, gadgetContext, isAgentTurn } = options;
  const index = messages.findLastIndex((message) => {
    return message.role === "user" && extractText(message.content).length > 0;
  });
  if (index < 0) {
    return undefined;
  }
  const message = messages[index]!;
  const rawText = extractText(message.content);
  return {
    index,
    metadata: message.metadata,
    modelText: getUserModelContentFromThreadMessage({
      metadata: message.metadata,
      content: rawText,
    }),
    consentMessage: Model.make("ChatClientMessage", {
      role: "user" as const,
      content: _toConsentText({ message, rawText, gadgetContext, isAgentTurn }),
    }),
  };
}

function _applyRewrittenLocalMessages(
  options: Readonly<{
    turnMessages: TurnMessages;
    rewrittenTokenText: string | undefined;
    latestLocalText: string | undefined;
  }>,
): Pick<TurnMessages, "localTokenMessages" | "localMessages"> {
  const { turnMessages, rewrittenTokenText, latestLocalText } = options;
  return {
    localTokenMessages:
      rewrittenTokenText !== undefined
        ? _replaceLastUserContent({
            messages: turnMessages.localTokenMessages,
            content: rewrittenTokenText,
          })
        : turnMessages.localTokenMessages,
    localMessages:
      latestLocalText !== undefined
        ? _replaceLastUserContent({
            messages: turnMessages.localMessages,
            content: latestLocalText,
          })
        : turnMessages.localMessages,
  };
}

function _selectHostedThreadEntries(
  options: Readonly<BuildFilteredHostedMessagesOptions>,
) {
  const { messages, turnMessages, isAgentTurn } = options;
  return filterHostedTurnMessages({
    messages,
    getText: (message) => {
      return extractText(message.content);
    },
    getConsentText: (message, rawText) => {
      return _toConsentText({
        message,
        rawText,
        gadgetContext: turnMessages.gadgetContext,
        isAgentTurn,
      });
    },
    latestUser:
      options.latestUserIndex >= 0
        ? { index: options.latestUserIndex, decision: options.latestDecision }
        : undefined,
  });
}

/**
 * Applies the hosted consent boundary to `messages` after checking the latest
 * user message, returning filtered hosted views and updated local dispatch
 * messages when the user accepted a suggestion rewrite.
 */
export function makeFilteredHostedTurnMessagesFromThread(
  options: Readonly<BuildFilteredHostedMessagesOptions>,
): {
  turnMessages: TurnMessages;
  consentMessages: readonly ChatClientMessage.T[];
} {
  const { turnMessages, isAgentTurn } = options;
  const apiMessages = _toFilteredApiMessages(
    _selectHostedThreadEntries(options),
  );
  const hostedChatMessages = toHostedChatMessages(apiMessages);
  const rewrittenTokenText =
    options.latestDecision?.status === "approved"
      ? options.latestDecision.text
      : undefined;
  const mentionCount = isAgentTurn
    ? ChatMentionToken.refsFromText(getLastQuestionFromMessages(apiMessages))
        .length
    : undefined;
  return {
    consentMessages: isAgentTurn
      ? toLocalModelMessages(apiMessages, turnMessages.gadgetContext)
      : hostedChatMessages,
    turnMessages: {
      ...turnMessages,
      apiMessages,
      hostedChatMessages,
      mentionCount,
      ..._applyRewrittenLocalMessages({
        turnMessages,
        rewrittenTokenText,
        latestLocalText: options.latestLocalText,
      }),
    },
  };
}
