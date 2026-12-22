import {
  buildClarificationAnswerLine,
  isClarificationAnswerLine,
  parseClarificationAnswerBody,
  parseCustomAnswerText,
} from "$/utils/chat/clarificationAnswerFormat";
import { hideEarlierDashboardRefs } from "@/lib/agent/dataAgent/pagePrivacy/hideEarlierPlaceholders/hideEarlierPlaceholders";
import type { ChatClientMessage } from "$/models/chat/ChatClientMessage/ChatClientMessage";

function _getPresetBody(text: string): string | undefined {
  if (!isClarificationAnswerLine(text)) {
    return undefined;
  }
  const body = parseClarificationAnswerBody(text);
  return body !== undefined && parseCustomAnswerText(body) === undefined
    ? body
    : undefined;
}

function _getDashboardAliases(text: string): readonly string[] {
  return [...text.matchAll(/\[\s*dashboard\s+(\d+)\s*\]/gi)].map((match) => {
    return `[dashboard ${Number(match[1])}]`;
  });
}

/**
 * Gets aliases removed from a preset answer for the initial-ask guard in
 * `resolveDashboardTargetForTurn`. Typed custom answers have no such aliases.
 */
export function getPresetDashboardAliases(text: string): readonly string[] {
  const body = _getPresetBody(text);
  return body === undefined ? [] : _getDashboardAliases(body);
}

/**
 * Neutralizes model-authored preset bodies while retaining typed custom text.
 */
export function hidePresetDashboardReferences(text: string): string {
  const body = _getPresetBody(text);
  if (body === undefined) {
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
      return _getDashboardAliases(message.content);
    }),
  );
}
