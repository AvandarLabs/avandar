/* oxlint-disable typescript/no-namespace */
import type {
  KeptVersionId,
  KeptVersionModel,
} from "$/models/KeptVersion/KeptVersion.types.ts";

export { KeptVersionParsers } from "$/models/KeptVersion/KeptVersionParsers/KeptVersionParsers.ts";

/** A value that a later save or a delete replaced, kept for its people. */
export namespace KeptVersion {
  /** Public type for t. */
  export type T<K extends keyof KeptVersionModel = "Read"> =
    KeptVersionModel[K];
  /** Public type for ID. */
  export type Id = KeptVersionId;
}
