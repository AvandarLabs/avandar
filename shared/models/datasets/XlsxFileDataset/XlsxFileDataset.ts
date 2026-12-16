/* oxlint-disable typescript/no-namespace */
import type {
  XlsxFileDatasetId,
  XlsxFileDatasetModel,
} from "$/models/datasets/XlsxFileDataset/XlsxFileDataset.types.ts";

export { XlsxFileDatasetParsers } from "$/models/datasets/XlsxFileDataset/XlsxFileDatasetParsers.ts";

/** Xlsx file dataset available to xlsx file dataset callers. */
export namespace XlsxFileDataset {
  /** Public type for t. */
  export type T<K extends keyof XlsxFileDatasetModel = "Read"> =
    XlsxFileDatasetModel[K];
  /** Public type for ID. */
  export type Id = XlsxFileDatasetId;
}
