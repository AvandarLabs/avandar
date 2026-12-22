import {
  buildClarificationAnswerLine,
  isClarificationAnswerLine,
  parseClarificationAnswerBody,
  parseCustomAnswerText,
} from "$/utils/chat/clarificationAnswerFormat";
import { hideEarlierDashboardRefs } from "@/lib/agent/dataAgent/pagePrivacy/hideEarlierPlaceholders/hideEarlierPlaceholders";
import type { ChatClientMessage } from "$/models/chat/ChatClientMessage/ChatClientMessage";

/**
 * Neutralizes model-authored preset bodies while retaining typed custom text.
 */
export function hidePresetDashboardReferences(text: string): string {
  if (!isClarificationAnswerLine(text)) {
    return text;
  }
  const body = parseClarificationAnswerBody(text);
  if (body === undefined || parseCustomAnswerText(body) !== undefined) {
    return text;
  }
  const noteStart = text.lastIndexOf("\n");
  const note =
    noteStart > 0 && text.slice(0, noteStart).endsWith("]")
      ? text.slice(noteStart)
      : "";
  return `${buildClarificationAnswerLine(hideEarlierDashboardRefs(body))}${note}`;
}

/**
 * Captures normalized numeric aliases in stored history before the latest
 * user.
 */
export function getShadowedDashboardAliasesFromMessages(
  messages: readonly ChatClientMessage.T[],
): ReadonlySet<string> {
  const latestUser = messages.findLastIndex((message) => {
    return message.role === "user";
  });
  return new Set(
    messages.slice(0, latestUser).flatMap((message) => {
      return [...message.content.matchAll(/\[\s*dashboard\s+(\d+)\s*\]/gi)].map(
        (match) => {
          return `[dashboard ${Number(match[1])}]`;
        },
      );
    }),
  );
}
