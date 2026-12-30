import type { ChatModelRunResult } from "@assistant-ui/react";

/**
 * Empties the result of a turn the user stopped or a newer turn overtook, so
 * the chat shows nothing late. It keeps the result's status, which marks a
 * question that was stopped after a model had it.
 */
export function emptyAbandonedResult(
  result: Readonly<ChatModelRunResult>,
): ChatModelRunResult {
  return result.status
    ? { content: [], status: result.status }
    : { content: [] };
}
