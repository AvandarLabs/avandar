/* oxlint-disable typescript/no-namespace, import/export */
import type {
  LocalChatModelBundle,
  LocalChatModelId,
  LocalChatModelRamGb,
  LocalChatModelT,
} from "$/models/chat/LocalChatModel/LocalChatModel.types.ts";

export { LocalChatModelModule as LocalChatModel } from "$/models/chat/LocalChatModel/LocalChatModelModule/LocalChatModelModule.ts";

/** Local chat model available to local chat model callers. */
export namespace LocalChatModel {
  /** Public type for t. */
  export type T = LocalChatModelT;
  /** Public type for ID. */
  export type Id = LocalChatModelId;
  /** Public type for ram gb. */
  export type RamGb = LocalChatModelRamGb;
  /** Public type for bundle. */
  export type Bundle = LocalChatModelBundle;
}
