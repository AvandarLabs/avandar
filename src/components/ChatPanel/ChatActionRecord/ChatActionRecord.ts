import { isString } from "@avandar/utils";
import { match } from "ts-pattern";
import { z } from "zod";
import { getClarificationAnswerFromContent } from "$/utils/chat/clarificationAnswerFormat";
import { extractText } from "@/components/ChatPanel/useAvandarChatRuntime/chatRuntimeTurnHelpers";

const ChatActionRecordSchema = z.discriminatedUnion("kind", [
  z.object({
    version: z.literal(1),
    kind: z.literal("clarification-answer"),
    question: z.string().optional(),
    answer: z.discriminatedUnion("kind", [
      z.object({ kind: z.literal("picked"), text: z.string() }),
      z.object({ kind: z.literal("typed"), text: z.string() }),
      z.object({ kind: z.literal("none-of-above") }),
    ]),
  }),
  z.object({ version: z.literal(1), kind: z.literal("different-lookup") }),
  z.object({ version: z.literal(1), kind: z.literal("fix-failed-query") }),
]);

/**
 * What the user did in a message the chat draws as a dimmed record instead
 * of a bubble. The question and the answer can hold real values that a
 * hosted model knows only as placeholders, so this stays in the message's
 * metadata in the browser and never goes into its content. For example,
 * deciding whether a user message draws a dimmed record.
 */
export type ChatActionRecordData = z.infer<typeof ChatActionRecordSchema>;

function _getRecordFromAnswerLine(
  text: string,
): ChatActionRecordData | undefined {
  const answer = getClarificationAnswerFromContent(text);
  return answer === undefined
    ? undefined
    : {
        version: 1,
        kind: "clarification-answer",
        answer: match(answer)
          .with({ kind: "none_of_above" }, () => {
            return { kind: "none-of-above" as const };
          })
          .with({ kind: "custom" }, (custom) => {
            return { kind: "typed" as const, text: custom.text };
          })
          .with({ kind: "preset" }, (preset) => {
            return { kind: "picked" as const, text: preset.text };
          })
          .exhaustive(),
      };
}

/**
 * Writes and reads the record of what the user did in a chat message. For
 * example, storing an answer on a user message or reading that record while
 * drawing the transcript.
 */
export const ChatActionRecord = {
  /** The message metadata that stores a record. */
  toMetadata: (
    record: ChatActionRecordData,
  ): { custom: { actionRecord: ChatActionRecordData } } => {
    return { custom: { actionRecord: record } };
  },

  /**
   * The record a user message stands for, or undefined for an ordinary
   * message. A stored `clarificationPresetLabel`, or a complete answer line
   * in the message's text, reads as an answer with no question.
   */
  getFromMessage: (
    message: Readonly<{
      metadata?: Readonly<{ custom?: Record<string, unknown> }>;
      content: ReadonlyArray<{ type: string }>;
    }>,
  ): ChatActionRecordData | undefined => {
    const custom = message.metadata?.custom;
    const rawRecord = custom?.actionRecord;
    if (rawRecord !== undefined) {
      const stored = ChatActionRecordSchema.safeParse(rawRecord);
      if (stored.success) {
        return stored.data;
      }
    }
    const label = custom?.clarificationPresetLabel;
    return isString(label)
      ? {
          version: 1,
          kind: "clarification-answer",
          answer: { kind: "picked", text: label },
        }
      : _getRecordFromAnswerLine(extractText(message.content));
  },
};
