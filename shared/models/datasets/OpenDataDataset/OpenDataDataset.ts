/* oxlint-disable typescript/no-namespace */
import type {
  OpenDataDatasetId,
  OpenDataDatasetModel,
} from "$/models/datasets/OpenDataDataset/OpenDataDataset.types.ts";

export { OpenDataDatasetParsers } from "$/models/datasets/OpenDataDataset/OpenDataDatasetParsers.ts";

/** Open data dataset available to open data dataset callers. */
export namespace OpenDataDataset {
  /** Public type for t. */
  export type T<K extends keyof OpenDataDatasetModel = "Read"> =
    OpenDataDatasetModel[K];
  /** Public type for ID. */
  export type Id = OpenDataDatasetId;
}
