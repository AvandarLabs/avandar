/* oxlint-disable typescript/no-namespace */
import type {
  GoogleSheetsDatasetId,
  GoogleSheetsDatasetModel,
} from "$/models/datasets/GoogleSheetsDataset/GoogleSheetsDataset.types.ts";

export { GoogleSheetsDatasetParsers } from "$/models/datasets/GoogleSheetsDataset/GoogleSheetsDatasetParsers.ts";

/** Google sheets dataset available to google sheets dataset callers. */
export namespace GoogleSheetsDataset {
  /** Public type for t. */
  export type T<K extends keyof GoogleSheetsDatasetModel = "Read"> =
    GoogleSheetsDatasetModel[K];
  /** Public type for ID. */
  export type Id = GoogleSheetsDatasetId;
}
