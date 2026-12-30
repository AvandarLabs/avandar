import { match } from "ts-pattern";
import { ChatActionRecord } from "@/components/ChatPanel/ChatActionRecord/ChatActionRecord";
import { ChatViewEvent } from "@/components/ChatPanel/ChatViewEvent/ChatViewEvent";
import { DiscoveryContinuationMessage } from "@/components/ChatPanel/DiscoveryContinuationMessage/DiscoveryContinuationMessage";
import type { ChatSessionKind } from "@/components/ChatPanel/ChatSessionIndex/ChatSessionIndex";
import type { TranscriptMessage } from "@/components/ChatPanel/ChatThread/ChatThread.types";
import type { ChatTurnStep } from "@/components/ChatPanel/ChatTurnProgress/ChatTurnStep.types";

/**
 * The words a reply opens with, before its turn reports any work: what the
 * user did in the message just before the reply at `index`.
 * `AssistantProgressBody` calls this for those opening words before the turn
 * reports a step.
 */
export function getOpeningStepFromMessages(
  options: Readonly<{
    messages: readonly TranscriptMessage[];
    index: number;
    sessionKind: ChatSessionKind;
  }>,
): ChatTurnStep {
  const { messages, index, sessionKind } = options;
  const userMessage = messages.slice(0, index).findLast((message) => {
    return message.role === "user" && !ChatViewEvent.isViewChange(message);
  });
  if (DiscoveryContinuationMessage.isInternal(userMessage?.metadata)) {
    return "found-match";
  }
  const record = userMessage && ChatActionRecord.getFromMessage(userMessage);
  return match(record?.kind)
    .returnType<ChatTurnStep>()
    .with("clarification-answer", () => {
      return "using-answer";
    })
    .with("different-lookup", () => {
      return "looking-another-way";
    })
    .with("fix-failed-query", () => {
      return "fixing-error";
    })
    .with(undefined, () => {
      return sessionKind === "case-design"
        ? "working-on-case-type"
        : "working-on-question";
    })
    .exhaustive();
}
