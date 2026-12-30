import type { ParsedAttempt } from "@sbfn/chat/PostChatMessages/parsing/parseOpenRouterResponse.ts";

/** Returns whether an OpenRouter attempt produced no usable response. */
export function isEmptyParsedAttempt(parsedAttempt: ParsedAttempt): boolean {
  return (
    !parsedAttempt.generatedSql &&
    !parsedAttempt.clarification &&
    !parsedAttempt.dashboardBlock &&
    !parsedAttempt.dashboardRename &&
    !parsedAttempt.dashboardEditRejected &&
    !parsedAttempt.mapUnavailable &&
    !parsedAttempt.createdCaseTypes &&
    !parsedAttempt.proposedCaseType &&
    parsedAttempt.text.length === 0
  );
}
