import { HostedAnswerText } from "$/agent/HostedAnswerText/HostedAnswerText.ts";
import { HostedUserMessage } from "$/agent/HostedUserMessage/HostedUserMessage.ts";
import { ChatMentionToken } from "$/agent/mentions/ChatMentionToken.ts";
import { prop } from "@avandar/utils";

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
    .map(prop("text"))
    .join("\n");
}

/**
 * The user and assistant text a title model may see.
 *
 * A later title request uses this string so the model never sees gadget
 * ids, SQL, or unmasked names. Pass the hosted turn's messages, the same
 * mask the turn used, and the offline-answer sentence. A hosted reply that
 * the chat shows with real values is read as the model wrote it.
 */
export function buildChatSessionTitleExcerpt(options: {
  messages: readonly ExcerptMessage[];
  mask: (text: string) => string;
  offlineAnswerText: string;
}): string {
  const kept = HostedUserMessage.filterMessages({
    messages: options.messages,
    getText: (message) => {
      return _textParts(message.content);
    },
  });
  const user = kept.findLast((entry) => {
    return entry.message.role === "user";
  });
  const assistant = kept.findLast((entry) => {
    return entry.message.role === "assistant";
  })?.message;
  const userText = options.mask(
    ChatMentionToken.toModelText(user?.text ?? "", (ref) => {
      return ref.gadgetType;
    }),
  );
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
  const excerpt = `user: ${userText}\nassistant: ${assistantText}`;
  return excerpt.length > EXCERPT_LIMIT
    ? excerpt.slice(0, EXCERPT_LIMIT)
    : excerpt;
}
