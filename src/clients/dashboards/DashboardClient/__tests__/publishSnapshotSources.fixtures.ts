/** Dataset and column rows for the publish snapshot source tests. */
import { Model } from "@avandar/models";
import {
  DATASET_IDS,
  WORKSPACE_ID,
} from "@/clients/dashboards/DashboardClient/__tests__/dashboardTransitionConstants";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { DatasetSource } from "$/models/datasets/DatasetSource/DatasetSource";

/** The one dataset these tests read. */
export const DATASET_ID = DATASET_IDS[0];

/** A dataset row of the given source type. */
export function _makeDataset(sourceType: DatasetSource.SourceType): Dataset.T {
  return Model.make("Dataset", {
    createdAt: "2026-08-14T00:00:00.000Z",
    dateOfLastSync: undefined,
    description: undefined,
    id: DATASET_ID,
    isRestricted: false,
    name: `A ${sourceType} dataset`,
    sourceType,
    ownerId: "55555555-5555-4555-8555-555555555555" as Dataset.T["ownerId"],
    ownerProfileId:
      "66666666-6666-4666-8666-666666666666" as Dataset.T["ownerProfileId"],
    workspaceId: WORKSPACE_ID,
    updatedAt: "2026-08-14T00:00:00.000Z",
  });
}

/**
 * A catalog row for the `population` column, stored under its original
 * header unless `name` says the user renamed it.
 */
export function _makeColumn(name: string): DatasetColumn.T {
  return Model.make("DatasetColumn", {
    columnIdx: 0,
    createdAt: "2026-08-14T00:00:00.000Z",
    dataType: "bigint",
    datasetId: DATASET_ID,
    description: undefined,
    detectedDataType: "BIGINT",
    id: "77777777-7777-4777-8777-777777777777" as DatasetColumn.Id,
    name,
    originalDataType: "BIGINT",
    originalName: "population",
    updatedAt: "2026-08-14T00:00:00.000Z",
    workspaceId: WORKSPACE_ID,
  });
}

/** Where a published `all_columns` snapshot's rows come from. */
export type SnapshotRowsOrigin =
  | "workspace-query"
  | "stored-dataset-parquet"
  | "open-data-parquet";

/**
 * Every source type must say where its `all_columns` snapshot comes from, so
 * adding a source type without deciding fails the type-check. A source with
 * no stored parquet in Storage (it is acquired live) must take the
 * workspace query, which reads its rows the same way a dashboard widget
 * does.
 */
export const EXPECTED_ORIGIN_BY_SOURCE_TYPE: Record<
  DatasetSource.SourceType,
  SnapshotRowsOrigin
> = {
  csv_file: "stored-dataset-parquet",
  google_sheets: "workspace-query",
  open_data: "open-data-parquet",
  pdf_file: "stored-dataset-parquet",
  postgres_table: "workspace-query",
  virtual: "workspace-query",
  xlsx_file: "stored-dataset-parquet",
};
