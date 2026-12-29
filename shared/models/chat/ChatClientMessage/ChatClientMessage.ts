/* oxlint-disable typescript/no-namespace */
import type {
  ChatClientMessageId,
  ChatClientMessageModel,
  ChatMessageRole as ChatMessageRoleT,
} from "$/models/chat/ChatClientMessage/ChatClientMessage.types.ts";

/** Chat client message available to chat client message callers. */
export namespace ChatClientMessage {
  /** Public type for t. */
  export type T<K extends keyof ChatClientMessageModel = "Read"> =
    ChatClientMessageModel[K];
  /** Public type for ID. */
  export type Id = ChatClientMessageId;
  /** Public type for chat message role. */
  export type ChatMessageRole = ChatMessageRoleT;
}
