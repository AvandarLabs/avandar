import { isDefined } from "@avandar/utils";
import { HostedAnswerText } from "$/agent/HostedAnswerText/HostedAnswerText.ts";
import { HostedUserMessage } from "$/agent/HostedUserMessage/HostedUserMessage.ts";
import { ChatMentionToken } from "$/agent/mentions/ChatMentionToken.ts";

const EXCERPT_LIMIT = 2000;

type ExcerptMessage = {
  role: string;
  content: unknown;
  metadata?: { custom?: Record<string, unknown> };
};

function _textParts(content: unknown): string {
  if (typeof content === "string") {
    return content;
  }
  if (!Array.isArray(content)) {
    return "";
  }
  return content
    .filter((part): part is { type: "text"; text: string } => {
      return (
        typeof part === "object" &&
        part !== null &&
        "type" in part &&
        part.type === "text" &&
        "text" in part &&
        typeof part.text === "string"
      );
    })
    .map((part) => {
      return part.text;
    })
    .join("\n");
}

type BuildExcerptOptions = {
  messages: readonly ExcerptMessage[];
  mask: (text: string) => string;
  offlineAnswerText: string;
  getTypedText: (content: string) => string | undefined;
};

/** The last message the user typed, masked. Empty when they typed nothing. */
function _buildUserLine(
  options: Readonly<
    Pick<BuildExcerptOptions, "mask" | "getTypedText"> & {
      userTexts: readonly string[];
    }
  >,
): string {
  const typedText = options.userTexts
    .map(options.getTypedText)
    .findLast(isDefined);
  if (typedText === undefined) {
    return "";
  }
  const namedText = ChatMentionToken.toModelText(typedText, (ref) => {
    return ref.gadgetType;
  });
  return `user: ${options.mask(namedText)}\n`;
}

/**
 * The user and assistant text a title model may see: the last message the
 * user typed, and the last answer. The user line is left out when they typed
 * nothing, as when they only picked options.
 *
 * A later title request uses this string so the model never sees gadget
 * ids, SQL, or unmasked names. Pass the hosted turn's messages, the same
 * mask the turn used, the offline-answer sentence, and a function that gets
 * the typed words of a user message, or undefined for a line the app wrote.
 * A hosted reply that the chat shows with real values is read as the model
 * wrote it.
 */
export function buildChatSessionTitleExcerpt(
  options: BuildExcerptOptions,
): string {
  const kept = HostedUserMessage.filterMessages({
    messages: options.messages,
    getText: (message) => {
      return _textParts(message.content);
    },
  });
  const userLine = _buildUserLine({
    mask: options.mask,
    getTypedText: options.getTypedText,
    userTexts: kept.flatMap((entry) => {
      return entry.message.role === "user" ? [entry.text] : [];
    }),
  });
  const assistant = kept.findLast((entry) => {
    return entry.message.role === "assistant";
  })?.message;
  const assistantIsOffline =
    assistant?.metadata?.custom?.isOfflineAnswer === true;
  const assistantText = assistantIsOffline
    ? options.offlineAnswerText
    : options.mask(
        ChatMentionToken.toModelText(
          HostedAnswerText.getModelText({
            text: _textParts(assistant?.content),
            metadata: assistant?.metadata,
          }),
          (ref) => {
            return ref.gadgetType;
          },
        ),
      );
  const excerpt = `${userLine}assistant: ${assistantText}`;
  return excerpt.length > EXCERPT_LIMIT
    ? excerpt.slice(0, EXCERPT_LIMIT)
    : excerpt;
}
