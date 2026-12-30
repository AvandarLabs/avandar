import { propEq } from "@avandar/utils";
import { extractText } from "@/components/ChatPanel/useAvandarChatRuntime/chatRuntimeTurnHelpers";
import type { ChatModelRunResult } from "@assistant-ui/react";

/**
 * Marks completed blank assistant replies whose turn only opened a question
 * card, using browser-only `metadata.custom.askedOnCard` so skipping the card
 * keeps the reply hidden live and after a reload. Never sent to hosted models,
 * title requests, or analytics.
 *
 * Written by `createChatModelAdapter` when a turn finishes and read by
 * `AssistantMessage` while rendering the transcript.
 */
export const QuestionCardReplyMessage = {
  /** Marks `result` with `askedOnCard: true` only when settled and blank. */
  markIfBlank: (result: ChatModelRunResult): ChatModelRunResult => {
    const isSettled =
      result.status?.type !== "running" && result.status?.type !== "incomplete";
    const content = result.content ?? [];
    const isBlank =
      content.every(propEq("type", "text")) &&
      extractText(content).trim() === "";
    return isSettled && isBlank
      ? {
          ...result,
          metadata: {
            ...result.metadata,
            custom: { ...result.metadata?.custom, askedOnCard: true },
          },
        }
      : result;
  },

  /** Whether a message's metadata marks a blank question-card reply. */
  isAskedOnCard: (
    messageMetadata: Readonly<{ custom?: Record<string, unknown> }> | undefined,
  ): boolean => {
    return messageMetadata?.custom?.askedOnCard === true;
  },
};
