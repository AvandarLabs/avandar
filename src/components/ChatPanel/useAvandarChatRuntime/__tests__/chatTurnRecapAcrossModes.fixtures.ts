import { INTERNAL } from "@assistant-ui/react";
import { propEq } from "@avandar/utils";
import type { ThreadMessages } from "@/components/ChatPanel/useAvandarChatRuntime/createChatModelAdapter/prepareTurnMessages";
import type {
  ChatModelRunResult,
  MessageStatus,
  ThreadMessageLike,
} from "@assistant-ui/react";

type RecapChainOptions = {
  keptReply: ChatModelRunResult;
  status: MessageStatus;
  keptQuestion?: string;
  canceledQuestion?: string;
  latestQuestion?: string;
  partial?: string;
  retry?: boolean;
};

function _keptMessages(options: RecapChainOptions): ThreadMessageLike[] {
  const content =
    options.keptReply.content?.filter(propEq("type", "text")) ?? [];
  return [
    {
      id: "u1",
      role: "user",
      content: options.keptQuestion ?? "Kept question",
    },
    {
      id: "a1",
      role: "assistant",
      content,
      metadata: options.keptReply.metadata,
      status: { type: "complete", reason: "stop" },
    },
  ];
}

function _predecessorMessages(options: RecapChainOptions): ThreadMessageLike[] {
  return [
    {
      id: "u2",
      role: "user",
      content: options.canceledQuestion ?? "Canceled question",
    },
    {
      id: "a2",
      role: "assistant",
      status: options.status,
      content: options.partial ? [{ type: "text", text: options.partial }] : [],
    },
  ];
}

/**
 * Builds actual `MessageRepository` parent chains for the outer recap tests,
 * retaining raw predecessor status and kept producer metadata at adapter input.
 */
export function makeOuterRecapChain(
  options: RecapChainOptions,
): ThreadMessages {
  const repository = new INTERNAL.MessageRepository();
  const messages: ThreadMessageLike[] = [
    ..._keptMessages(options),
    ..._predecessorMessages(options),
    ...(options.retry
      ? []
      : [
          {
            id: "u3",
            role: "user" as const,
            content: options.latestQuestion ?? "Newest question",
          },
        ]),
  ];
  let parentId: string | null = null;
  messages.forEach((message) => {
    const converted = INTERNAL.fromThreadMessageLike(message, message.id!, {
      type: "complete",
      reason: "stop",
    });
    repository.addOrUpdateMessage(parentId, converted);
    parentId = converted.id;
  });
  return repository.getMessages(options.retry ? "u2" : "u3");
}
