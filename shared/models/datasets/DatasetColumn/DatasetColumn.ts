/* oxlint-disable typescript/no-namespace */
import type {
  DatasetColumnId,
  DatasetColumnModel,
  ImportedDatasetColumn,
} from "$/models/datasets/DatasetColumn/DatasetColumn.types.ts";

export { DatasetColumnParsers } from "$/models/datasets/DatasetColumn/DatasetColumnParsers.ts";

/** Dataset column available to dataset column callers. */
export namespace DatasetColumn {
  /** Public type for t. */
  export type T<K extends keyof DatasetColumnModel = "Read"> =
    DatasetColumnModel[K];
  /** Public type for ID. */
  export type Id = DatasetColumnId;
  /** Public type for imported. */
  export type Imported = ImportedDatasetColumn;
}
