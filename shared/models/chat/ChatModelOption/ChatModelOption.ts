/* oxlint-disable typescript/no-namespace, import/export */
import type {
  ChatModelLicenseTier,
  ChatModelOptionGroup,
  ChatModelOptionModel,
} from "$/models/chat/ChatModelOption/ChatModelOption.types.ts";

export { ChatModelOptionModule as ChatModelOption } from "$/models/chat/ChatModelOption/ChatModelOptionModule/ChatModelOptionModule.ts";

/** Chat model option available to chat model option callers. */
export namespace ChatModelOption {
  /** Public type for t. */
  export type T<K extends keyof ChatModelOptionModel = "Read"> =
    ChatModelOptionModel[K];
  /** Public type for license tier. */
  export type LicenseTier = ChatModelLicenseTier;
  /** Public type for option group. */
  export type OptionGroup = ChatModelOptionGroup;
}
