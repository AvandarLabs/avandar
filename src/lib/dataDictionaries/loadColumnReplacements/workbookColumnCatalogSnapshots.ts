import { DatasetColumnClient } from "@/clients/datasets/DatasetColumnClient";
import { AvaQueryClient } from "@/config/AvaQueryClient";
import type { RefreshSnapshot } from "./mergeWorkbookColumnSnapshots";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { Query } from "@tanstack/react-query";

/** Complete column rows supplied to a workbook catalog merge. */
export type Columns = readonly DatasetColumn.T[];
/** Dataset-indexed rows for merging a delayed catalog read. */
export type ColumnBuckets = Map<Dataset.Id, Columns>;
/** Per-dataset refresh evidence retained across request generations. */
export type Snapshots = Map<Dataset.Id, RefreshSnapshot>;

/** Reads the IDs from an exact complete catalog filter. */
export function getWorkbookCatalogFilterIds({
  params,
  field,
}: {
  params: unknown;
  field: "dataset_id" | "workspace_id";
}): readonly unknown[] {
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
  return Array.isArray(ids) ? ids : [Reflect.get(filter, "eq")];
}

/** Groups rows once for delayed and manually edited catalog snapshots. */
export function groupWorkbookColumns(rows: Columns): ColumnBuckets {
  const result = new Map<Dataset.Id, DatasetColumn.T[]>();
  rows.forEach((column) => {
    const bucket = result.get(column.datasetId);
    if (bucket) {
      bucket.push(column);
    } else {
      result.set(column.datasetId, [column]);
    }
  });
  return result;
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
export function collectRelatedWorkbookColumnSnapshots({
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
        ...getWorkbookCatalogFilterIds({ params, field: "dataset_id" }),
        ...getWorkbookCatalogFilterIds({
          params,
          field: "workspace_id",
        }).flatMap((id) => {
          return workspaceDatasets.get(id) ?? [];
        }),
      ].filter((id): id is Dataset.Id => {
        return snapshots.has(id as Dataset.Id);
      });
      if (ids.length > 0) {
        const grouped = groupWorkbookColumns(rows);
        new Set(ids).forEach((id) => {
          result.get(id)?.push(grouped.get(id) ?? []);
        });
      }
    });
  return result;
}
