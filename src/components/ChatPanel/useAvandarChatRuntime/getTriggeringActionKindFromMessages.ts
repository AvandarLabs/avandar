import { match } from "ts-pattern";
import { ChatActionRecord } from "@/components/ChatPanel/ChatActionRecord/ChatActionRecord";
import { ChatViewEvent } from "@/components/ChatPanel/ChatViewEvent/ChatViewEvent";
import { DiscoveryContinuationMessage } from "@/components/ChatPanel/DiscoveryContinuationMessage/DiscoveryContinuationMessage";
import type { useLocalRuntime } from "@assistant-ui/react";

type ThreadMessages = ReturnType<
  ReturnType<typeof useLocalRuntime>["thread"]["getState"]
>["messages"];

/**
 * Classifies whether the user message that triggered the current assistant run
 * consumes or preserves an active clarification card.
 * `useChatSessionLifecycle` uses the result to consume or keep the active
 * clarification card.
 */
export function getTriggeringActionKindFromMessages(
  messages: ThreadMessages,
): "consumes-card" | "keeps-card" | undefined {
  if (messages.at(-1)?.role !== "assistant") {
    return undefined;
  }
  const trigger = messages.slice(0, -1).findLast((message) => {
    return !ChatViewEvent.isViewChange(message);
  });
  if (trigger?.role === "user") {
    if (DiscoveryContinuationMessage.isInternal(trigger.metadata)) {
      return "consumes-card";
    }
    if (trigger.metadata?.custom?.actionRecord !== undefined) {
      const record = ChatActionRecord.getFromMessage(trigger);
      if (record) {
        return match(record.kind)
          .with("clarification-answer", "different-lookup", () => {
            return "consumes-card" as const;
          })
          .with("fix-failed-query", () => {
            return "keeps-card" as const;
          })
          .exhaustive();
      }
    }
  }
  return undefined;
}
