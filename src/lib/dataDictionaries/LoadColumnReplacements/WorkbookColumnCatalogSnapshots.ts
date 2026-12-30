import { isArray, makeBucketMap } from "@avandar/utils";
import { DatasetColumnClient } from "@/clients/datasets/DatasetColumnClient";
import { AvaQueryClient } from "@/config/AvaQueryClient";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { RefreshSnapshot } from "./MergeWorkbookColumnSnapshots";
import type { Query } from "@tanstack/react-query";

/** Complete column rows supplied to a workbook catalog merge. */
export type Columns = DatasetColumn.T[];
/** Dataset-indexed rows for merging a delayed catalog read. */
export type ColumnBuckets = Map<Dataset.Id, Columns>;
/** Per-dataset refresh evidence retained across request generations. */
export type Snapshots = Map<Dataset.Id, RefreshSnapshot>;

/** Reads the IDs from an exact complete catalog filter. */
function getWorkbookCatalogFilterIdsFromParams({
  params,
  field,
}: {
  params: unknown;
  field: "dataset_id" | "workspace_id";
}): unknown[] {
  if (!params || typeof params !== "object") {
    return [];
  }
  const filters = Reflect.get(params, "where");
  if (
    !filters ||
    typeof filters !== "object" ||
    Object.keys(filters).length !== 1
  ) {
    return [];
  }
  const filter = Reflect.get(filters, field);
  if (
    !filter ||
    typeof filter !== "object" ||
    Object.keys(filter).length !== 1
  ) {
    return [];
  }
  const ids = Reflect.get(filter, "in");
  return isArray(ids) ? [...ids] : [Reflect.get(filter, "eq")];
}

/** Groups rows once for delayed and manually edited catalog snapshots. */
function makeColumnBucketsFromWorkbookColumns(
  rows: readonly DatasetColumn.T[],
): ColumnBuckets {
  return makeBucketMap(rows, { key: "datasetId" });
}

function _indexWorkspaceDatasets(snapshots: Snapshots) {
  const workspaceDatasets = new Map<unknown, Dataset.Id[]>();
  snapshots.forEach((snapshot, datasetId) => {
    const workspaceId = snapshot.original[0]?.workspaceId;
    if (workspaceId !== undefined) {
      const ids = workspaceDatasets.get(workspaceId) ?? [];
      ids.push(datasetId);
      workspaceDatasets.set(workspaceId, ids);
    }
  });
  return workspaceDatasets;
}

/** Collects matching catalog buckets for pending workbook refreshes. */
function getRelatedWorkbookColumnSnapshotsFromCatalog({
  query,
  snapshots,
}: {
  query: Query;
  snapshots: Snapshots;
}): Map<Dataset.Id, Columns[]> {
  const result = new Map<Dataset.Id, Columns[]>();
  const workspaceDatasets = _indexWorkspaceDatasets(snapshots);
  snapshots.forEach((_, datasetId) => {
    result.set(datasetId, []);
  });
  AvaQueryClient.getQueryCache()
    .findAll({
      queryKey: DatasetColumnClient.QueryKeys.getAll(),
    })
    .forEach((catalog) => {
      const rows = catalog.state.data as Columns | undefined;
      if (catalog === query || rows === undefined) {
        return;
      }
      const params = catalog.queryKey[2];
      const ids = [
        ...getWorkbookCatalogFilterIdsFromParams({
          params,
          field: "dataset_id",
        }),
        ...getWorkbookCatalogFilterIdsFromParams({
          params,
          field: "workspace_id",
        }).flatMap((id) => {
          return workspaceDatasets.get(id) ?? [];
        }),
      ].filter((id): id is Dataset.Id => {
        return new Set<unknown>(snapshots.keys()).has(id);
      });
      if (ids.length > 0) {
        const grouped = makeColumnBucketsFromWorkbookColumns(rows);
        new Set(ids).forEach((id) => {
          result.get(id)?.push(grouped.get(id) ?? []);
        });
      }
    });
  return result;
}

/**
 * Catalog filter IDs, dataset buckets, and related workbook snapshots.
 *
 * Called only by `refreshWorkbookColumnCache`.
 */
export const WorkbookColumnCatalogSnapshots = {
  /** Reads the IDs from an exact complete catalog filter. */
  getWorkbookCatalogFilterIdsFromParams,

  /** Groups rows once for delayed and manually edited catalog snapshots. */
  makeColumnBucketsFromWorkbookColumns,

  /** Collects matching catalog buckets for pending workbook refreshes. */
  getRelatedWorkbookColumnSnapshotsFromCatalog,
};
