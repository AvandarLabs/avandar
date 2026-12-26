/* oxlint-disable typescript/no-namespace */
import type {
  CsvFileDatasetId,
  CsvFileDatasetModel,
} from "$/models/datasets/CsvFileDataset/CsvFileDataset.types.ts";

export { CsvFileDatasetParsers } from "$/models/datasets/CsvFileDataset/CsvFileDatasetParsers.ts";

/** CSV file dataset available to CSV file dataset callers. */
export namespace CsvFileDataset {
  /** Public type for t. */
  export type T<K extends keyof CsvFileDatasetModel = "Read"> =
    CsvFileDatasetModel[K];
  /** Public type for ID. */
  export type Id = CsvFileDatasetId;
}
