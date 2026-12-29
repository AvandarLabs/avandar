import { propEq } from "@avandar/utils";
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

/**
 * Whether the assistant message at `index` says nothing that the user's next
 * message does not already show. That message answers a question card, and
 * this reply is blank or only repeats the question the answer's record
 * shows. A reply that holds a result or a dashboard card is never covered.
 */
export function isReplyCoveredByAnswer(
  options: Readonly<{
    messages: readonly TranscriptMessage[];
    index: number;
  }>,
): boolean {
  const { messages, index } = options;
  const reply = messages[index];
  const nextMessage = messages.slice(index + 1).find((message) => {
    return !ChatViewEvent.isViewChange(message);
  });
  if (
    !reply?.content.every(propEq("type", "text")) ||
    nextMessage?.role !== "user"
  ) {
    return false;
  }
  const text = _getComparableText(reply);
  if (DiscoveryContinuationMessage.isInternal(nextMessage.metadata)) {
    return text === "";
  }
  const record = ChatActionRecord.getFromMessage(nextMessage);
  return record?.kind === "clarification-answer"
    ? text === "" || text === record.question?.trim()
    : record?.kind === "different-lookup" && text === "";
}
