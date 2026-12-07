/* oxlint-disable typescript/no-namespace */
import type {
  ChatGeneratedSql,
  ChatResponseId,
  ChatResponseModel,
} from "$/models/chat/ChatResponse/ChatResponse.types.ts";
import type {
  ChatCreatedCaseType,
  ChatProposedCaseType,
} from "$/types/chat.types.ts";

/** Chat response available to chat response callers. */
export namespace ChatResponse {
  /** Public type for t. */
  export type T<K extends keyof ChatResponseModel = "Read"> =
    ChatResponseModel[K];
  /** Public type for ID. */
  export type Id = ChatResponseId;
  /** Public type for generated SQL. */
  export type GeneratedSql = ChatGeneratedSql;
  /** Public type for created case type. */
  export type CreatedCaseType = ChatCreatedCaseType;
  /** Public type for proposed case type. */
  export type ProposedCaseType = ChatProposedCaseType;
}
