import { propEq } from "@avandar/utils";
import { match } from "ts-pattern";
import { ChatActionRecord } from "@/components/ChatPanel/ChatActionRecord/ChatActionRecord";
import { ChatViewEvent } from "@/components/ChatPanel/ChatViewEvent/ChatViewEvent";
import { DiscoveryContinuationMessage } from "@/components/ChatPanel/DiscoveryContinuationMessage/DiscoveryContinuationMessage";
import { OfflineAnswerMessage } from "@/components/ChatPanel/OfflineAnswerMessage/OfflineAnswerMessage";
import { extractText } from "@/components/ChatPanel/useAvandarChatRuntime/chatRuntimeTurnHelpers";
import type { TranscriptMessage } from "@/components/ChatPanel/ChatThread/ChatThread.types";

function _getComparableText(reply: TranscriptMessage): string {
  const text = extractText(reply.content);
  return (
    OfflineAnswerMessage.isOfflineAnswer(reply.metadata)
      ? OfflineAnswerMessage.getTextWithoutStatusLines(text)
      : text
  ).trim();
}

function _findNextNonViewMessage(
  options: Readonly<{
    messages: readonly TranscriptMessage[];
    startIndex: number;
  }>,
): TranscriptMessage | undefined {
  const { messages, startIndex } = options;
  /* oxlint-disable-next-line avandar/require-imperative-reason --
     Walks from a computed start and stops at the first match. `slice` would
     copy the thread per reply, and `find` would start at the first message. */
  for (let index = startIndex; index < messages.length; index += 1) {
    const message = messages[index]!;
    if (!ChatViewEvent.isViewChange(message)) {
      return message;
    }
  }
  return undefined;
}

/**
 * Whether the assistant message at `index` says nothing that the user's next
 * message does not already show. That message answers a question card, and
 * this reply is blank or only repeats the question the answer's record
 * shows. A reply that holds a result or a dashboard card is never covered.
 * A failed, stopped, or still-running reply is never covered this way.
 * `AssistantMessage` calls this to hide a covered reply.
 */
export function isReplyCoveredByAnswer(
  options: Readonly<{
    messages: readonly TranscriptMessage[];
    index: number;
  }>,
): boolean {
  const { messages, index } = options;
  const reply = messages[index];
  if (
    !reply?.content.every(propEq("type", "text")) ||
    reply.status?.type === "incomplete" ||
    reply.status?.type === "running"
  ) {
    return false;
  }
  const nextMessage = _findNextNonViewMessage({
    messages,
    startIndex: index + 1,
  });
  if (nextMessage?.role === "user") {
    const text = _getComparableText(reply);
    if (DiscoveryContinuationMessage.isInternal(nextMessage.metadata)) {
      return text === "";
    }
    return match(ChatActionRecord.getFromMessage(nextMessage))
      .with({ kind: "clarification-answer" }, (answerRecord) => {
        return text === "" || text === answerRecord.question?.trim();
      })
      .with({ kind: "different-lookup" }, () => {
        return text === "";
      })
      .with({ kind: "fix-failed-query" }, () => {
        return false;
      })
      .with(undefined, () => {
        return false;
      })
      .exhaustive();
  }
  return false;
}
