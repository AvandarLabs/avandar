/* oxlint-disable typescript/no-namespace */
import type {
  LocalPublicDatasetModel,
  LocalPublicDataset as LocalPublicDatasetRead,
} from "@/models/LocalPublicDataset/LocalPublicDataset.types";

export { LocalPublicDatasetParsers } from "@/models/LocalPublicDataset/LocalPublicDatasetParsers";

/** Cached public dataset metadata stored by the browser client. */
export namespace LocalPublicDataset {
  /** Public type for t. */
  export type T<K extends keyof LocalPublicDatasetModel = "Read"> =
    LocalPublicDatasetModel[K];
  /** Public type for model. */
  export type Model = LocalPublicDatasetModel;
  /** Public type for read. */
  export type Read = LocalPublicDatasetRead;
}
