import { makeMap, propEq } from "@avandar/utils";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { DuckDbColumnSchema } from "@/clients/DuckDbClient/DuckDbClient.types";
/**
 * The columns background transcoding may reconcile, by original name. A
 * keep-original copy shares its converted column's original name but is not
 * a column of the file, so it is left out and never shadows the column it
 * copies.
 */
function getReconcilableColumnsFromImportedColumns(
  columns: readonly DatasetColumn.T[],
): Map<string, DatasetColumn.T> {
  return makeMap(columns.filter(propEq("dictionaryBindingId", undefined)), {
    key: "originalName",
  });
}

async function _loadReconcilableColumns(
  datasetId: Dataset.Id,
): Promise<DatasetColumn.T[] | undefined> {
  // Lazy import to avoid a circular module load; these clients pull in
  // LocalDatasetClient transitively for cloud-fetch fallbacks.
  const { DatasetClient } =
    await import("@/clients/datasets/DatasetClient/DatasetClient");
  const { DatasetColumnClient } =
    await import("@/clients/datasets/DatasetColumnClient");

  let existingDataset;
  try {
    existingDataset = await DatasetClient.getOne({
      where: { id: { eq: datasetId } },
    });
  } catch {
    return undefined;
  }
  if (!existingDataset) {
    return undefined;
  }

  try {
    const existingColumns = await DatasetColumnClient.getAll({
      where: { dataset_id: { eq: datasetId } },
    });
    return existingColumns && existingColumns.length > 0
      ? existingColumns
      : undefined;
  } catch {
    return undefined;
  }
}

/** Refreshes detected types while preserving every saved column choice. */
async function reconcileImportedColumns(params: {
  datasetId: Dataset.Id;
  transcodeColumns: readonly DuckDbColumnSchema[];
}): Promise<{ changedCount: number }> {
  const existingColumns = await _loadReconcilableColumns(params.datasetId);
  if (!existingColumns) {
    return { changedCount: 0 };
  }
  const { DatasetColumnClient } =
    await import("@/clients/datasets/DatasetColumnClient");
  const byName = getReconcilableColumnsFromImportedColumns(existingColumns);

  let changedCount = 0;
  for (const detected of params.transcodeColumns) {
    const existing = byName.get(detected.column_name);
    if (!existing || existing.detectedDataType === detected.column_type) {
      continue;
    }
    try {
      await DatasetColumnClient.update({
        id: existing.id,
        data: { detectedDataType: detected.column_type },
      });
      changedCount += 1;
    } catch {
      // The projection uses physical types even when this write fails.
    }
  }
  return { changedCount };
}

/**
 * Reconciles imported workbook columns against the saved catalog.
 *
 * `reconcileImportedColumns` is called only by
 * `runBackgroundParquetTranscoding`.
 */
export const ReconcileImportedColumns = {
  /** The columns background transcoding may reconcile, by original name. */
  getReconcilableColumnsFromImportedColumns,

  /** Refreshes detected types while preserving every saved column choice. */
  reconcileImportedColumns,
};
