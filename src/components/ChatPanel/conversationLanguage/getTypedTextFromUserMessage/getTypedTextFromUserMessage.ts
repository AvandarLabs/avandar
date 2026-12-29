import { getClarificationAnswerFromContent } from "$/utils/chat/clarificationAnswerFormat";
import { shouldSkipUserMessageConsent } from "@/components/ChatPanel/useAvandarChatRuntime/shouldSkipUserMessageConsent/shouldSkipUserMessageConsent";

/**
 * Gets the words a person typed in one user message, or undefined when they
 * typed none: a clicked option, a page change, or any other line the app
 * wrote, all of which are fully inside square brackets.
 *
 * Use it wherever a person's own words matter more than the last line of the
 * thread, for example to detect their language or to name a chat.
 */
export function getTypedTextFromUserMessage(
  content: string,
): string | undefined {
  const answer = getClarificationAnswerFromContent(content);
  if (answer?.kind === "custom") {
    return answer.text;
  }
  const text = content.trim();
  const isAppLine =
    shouldSkipUserMessageConsent(text) ||
    (text.startsWith("[") && text.endsWith("]"));
  return isAppLine || text === "" ? undefined : content;
}
