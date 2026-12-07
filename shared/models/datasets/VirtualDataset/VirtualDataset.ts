/* oxlint-disable typescript/no-namespace */
import type {
  VirtualDatasetId,
  VirtualDatasetModel,
} from "$/models/datasets/VirtualDataset/VirtualDataset.types.ts";

export { VirtualDatasetParsers } from "$/models/datasets/VirtualDataset/VirtualDatasetParsers.ts";

/** Virtual dataset available to virtual dataset callers. */
export namespace VirtualDataset {
  /** Public type for t. */
  export type T<K extends keyof VirtualDatasetModel = "Read"> =
    VirtualDatasetModel[K];
  /** Public type for ID. */
  export type Id = VirtualDatasetId;
}
