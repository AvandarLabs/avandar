/* oxlint-disable typescript/no-namespace, import/export */
import type { AvaDataTypeT } from "$/models/datasets/AvaDataType/AvaDataType.types.ts";

export { AvaDataTypeModule as AvaDataType } from "$/models/datasets/AvaDataType/AvaDataTypeModule.ts";

/** Ava data type available to ava data type callers. */
export namespace AvaDataType {
  /** Public type for t. */
  export type T = AvaDataTypeT;
}
