/* oxlint-disable typescript/no-namespace, import/export */
import type {
  ChatApp as ChatAppT,
  ChatPageContextId,
  ChatPageContextModel,
  ChatPageContextResultColumn,
} from "$/models/chat/ChatPageContext/ChatPageContext.types.ts";

export { ChatPageContextModule as ChatPageContext } from "$/models/chat/ChatPageContext/ChatPageContextModule.ts";

/** Chat page context available to chat page context callers. */
export namespace ChatPageContext {
  /** Public type for t. */
  export type T<K extends keyof ChatPageContextModel = "Read"> =
    ChatPageContextModel[K];
  /** Public type for ID. */
  export type Id = ChatPageContextId;
  /** Public type for chat app. */
  export type ChatApp = ChatAppT;
  /** Public type for result column. */
  export type ResultColumn = ChatPageContextResultColumn;
}
