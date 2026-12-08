/* oxlint-disable typescript/no-namespace */
import type {
  PdfFileDatasetId,
  PdfFileDatasetModel,
} from "$/models/datasets/PdfFileDataset/PdfFileDataset.types.ts";

export { PdfFileDatasetParsers } from "$/models/datasets/PdfFileDataset/PdfFileDatasetParsers.ts";

/** PDF file dataset available to PDF file dataset callers. */
export namespace PdfFileDataset {
  /** Public type for t. */
  export type T<K extends keyof PdfFileDatasetModel = "Read"> =
    PdfFileDatasetModel[K];
  /** Public type for ID. */
  export type Id = PdfFileDatasetId;
}
