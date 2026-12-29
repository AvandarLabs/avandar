import { constant, isDefined, propEq } from "@avandar/utils";
import { ChatMentionToken } from "$/agent/mentions/ChatMentionToken";
import { getTypedTextFromUserMessage } from "@/components/ChatPanel/conversationLanguage/getTypedTextFromUserMessage/getTypedTextFromUserMessage";
import { extractText } from "@/components/ChatPanel/useAvandarChatRuntime/chatRuntimeTurnHelpers";
import { getLanguageDetectionFromText } from "@/i18n/getSupportedLocaleFromText/getLanguageDetectionFromText";
import type { TextLanguageDetection } from "@/i18n/getSupportedLocaleFromText/getLanguageDetectionFromText";
import type { SupportedLocale } from "@/i18n/locales";

/**
 * A thread and, when the model wrote words for the reply being finished,
 * those words.
 */
export type ConversationLanguageSource = Readonly<{
  messages: ReadonlyArray<{
    role: string;
    content: string | ReadonlyArray<{ type: string }>;
  }>;
  replyText?: string;
}>;

// Text that can be in another language than the sentence around it: code,
// quoted names, and the progress labels an offline reply starts with.
const NON_PROSE_PATTERNS = [
  /```[\s\S]*?(?:```|$)/g,
  /`[^`\n]*`/g,
  /^_\(.*\)_$/gm,
  /"[^"\n]*"|“[^”\n]*”|«[^»\n]*»|「[^」\n]*」/g,
  /(?<![\p{L}\p{N}])'(?:''|(?<=\p{L})'(?=\p{L})|[^'\n])*'(?![\p{L}\p{N}])/gu,
  /(?<![\p{L}\p{N}])‘(?:(?<=\p{L})’(?=\p{L})|[^’\n])*’(?![\p{L}\p{N}])/gu,
];

function _keepProse(text: string): string {
  return NON_PROSE_PATTERNS.reduce(
    (prose, pattern) => {
      return prose.replace(pattern, " ");
    },
    ChatMentionToken.toDisplayText(text, constant("")),
  );
}

/**
 * Gets the app language a chat is being held in: the language of the reply
 * being finished, else of the last message the person typed, falling back past
 * inconclusive messages only. Returns undefined when the latest clear language
 * is unsupported or none is clear.
 *
 * Use it for text that belongs to the conversation rather than to the app,
 * for example a chat's title.
 */
export function getConversationLocaleFromMessages(
  source: ConversationLanguageSource,
): SupportedLocale | undefined {
  const typedTexts = source.messages
    .filter(propEq("role", "user"))
    .map(({ content }) => {
      return getTypedTextFromUserMessage(
        typeof content === "string" ? content : extractText(content),
      );
    })
    .reverse();
  const detection = [source.replyText, ...typedTexts]
    .filter(isDefined)
    .reduce<TextLanguageDetection>(
      (current, text) => {
        return current.kind === "unknown"
          ? getLanguageDetectionFromText(_keepProse(text))
          : current;
      },
      { kind: "unknown" },
    );
  return detection.kind === "supported" ? detection.locale : undefined;
}
