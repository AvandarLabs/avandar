import { propEq } from "@avandar/utils";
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

function _getDashboardAliases(text: string): string[] {
  return [...text.matchAll(/\[\s*dashboard\s+(\d+)\s*\]/gi)].map((match) => {
    return `[dashboard ${Number(match[1])}]`;
  });
}

/**
 * Gets aliases removed from a preset answer for the initial-ask guard in
 * `getDashboardTargetFromTurn`. Typed custom answers have no such aliases.
 */
export function getDashboardAliasesFromPresetAnswer(text: string): string[] {
  const body = _getPresetBody(text);
  return body === undefined ? [] : _getDashboardAliases(body);
}

/**
 * Hides earlier `[dashboard N]` references in a preset clarification answer the
 * model wrote. Typed answers and other text come back unchanged.
 *
 * Called by `askConversationDataAgent` on the latest user message of a hosted
 * turn's opening recap, so an old reference cannot select a new dashboard.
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
 * Collects the `[dashboard N]` references that appear in messages before the
 * latest user message. `createHostedDashboardNameMasker` keeps them so that, on
 * the conversation's first ask, a target named by one of those references needs
 * the user's confirmation.
 */
export function getShadowedDashboardAliasesFromMessages(
  messages: readonly ChatClientMessage.T[],
): Set<string> {
  const latestUser = messages.findLastIndex(propEq("role", "user"));
  return new Set(
    messages.slice(0, latestUser).flatMap((message) => {
      return _getDashboardAliases(message.content);
    }),
  );
}
