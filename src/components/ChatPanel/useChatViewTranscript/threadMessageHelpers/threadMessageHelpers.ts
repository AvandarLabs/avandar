import type { ThreadMessageLike } from "@assistant-ui/react";

type ThreadMessageSource = {
  id: string;
  role: ThreadMessageLike["role"];
  content: ThreadMessageLike["content"];
  status?: ThreadMessageLike["status"];
  metadata?: {
    custom?: Record<string, unknown>;
  };
};

function _getUnfinishedStatus(
  message: Readonly<ThreadMessageSource>,
): ThreadMessageLike["status"] {
  const { role, status } = message;
  return role === "assistant" &&
    status !== undefined &&
    status.type !== "complete"
    ? {
        type: "incomplete",
        reason: status.type === "incomplete" ? status.reason : "cancelled",
      }
    : undefined;
}

/**
 * Converts a live thread message into a reset-safe like, copying custom
 * metadata so hidden view and discovery flags survive and keeping unfinished
 * assistant status without raw error text.
 */
export function makeLikeFromThreadMessage(
  message: Readonly<ThreadMessageSource>,
): ThreadMessageLike {
  const status = _getUnfinishedStatus(message);
  return {
    id: message.id,
    role: message.role,
    content: message.content,
    ...(status ? { status } : {}),
    metadata: {
      custom: { ...(message.metadata?.custom ?? {}) },
    },
  };
}

/**
 * Converts live thread messages to likes, for example when preparing a thread
 * reset.
 * Returns one reset-safe like for each input message.
 */
export function makeLikesFromThreadMessages(
  messages: readonly ThreadMessageSource[],
): ThreadMessageLike[] {
  return messages.map(makeLikeFromThreadMessage);
}
