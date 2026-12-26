import type { Model } from "@avandar/models";
import type { UUID } from "@avandar/utils";

type ModelType = "ChatClientMessage";

/** Role of a message in a chat thread sent to the assistant API. */
export type ChatMessageRole = "user" | "assistant" | "system";

/** Public type for chat client message ID. */
export type ChatClientMessageId = UUID<ModelType>;

/** Public type for chat client message read. */
export type ChatClientMessageRead = Model.Base<
  ModelType,
  {
    role: ChatMessageRole;
    content: string;
  }
>;

/** Public type for chat client message model. */
export type ChatClientMessageModel = {
  Read: ChatClientMessageRead;
};
