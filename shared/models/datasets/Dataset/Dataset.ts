/* oxlint-disable typescript/no-namespace */
import type {
  DatasetId,
  DatasetModel,
  DatasetWithColumns,
} from "$/models/datasets/Dataset/Dataset.types.ts";

export { DatasetParsers } from "$/models/datasets/Dataset/DatasetParsers.ts";

/** Dataset available to dataset callers. */
export namespace Dataset {
  /** Public type for t. */
  export type T<K extends keyof DatasetModel = "Read"> = DatasetModel[K];
  /** Public type for ID. */
  export type Id = DatasetId;
  /** Public type for with columns. */
  export type WithColumns = DatasetWithColumns;
}
