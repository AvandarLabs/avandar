import type { AvaDataType } from "$/models/datasets/AvaDataType/AvaDataType";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";

/** Dataset metadata needed by publication-slice controls. */
export type PublishSliceDataset = {
  id: Dataset.Id;
  name: string;
  columns: readonly DatasetColumn.T[];
  queriedColumns: readonly string[];
  treatAsAllColumns: boolean;
  /** True when editing restrictions for a map input without a dataset file. */
  isMapOnly?: boolean;
};

/** Column metadata needed to select a supported row-filter editor. */
export type FilterableColumn = {
  name: string;
  type: AvaDataType.T;
};
