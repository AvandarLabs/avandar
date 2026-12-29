import {
  isFreshAt,
  normalizeColumns,
} from "$/models/relations/RelationCacheKey/RelationCacheKey";
import { DatasetDuckDbCoordinator } from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";
import { getProjectionKey } from "@/clients/qetl/QueryMediator/relationLoading/getColumnReplacementsFromColumns/getColumnReplacementsFromColumns";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";

/** The key of a dataset loaded with no renames, casts, or conversions. */
const EMPTY_PROJECTION_KEY = getProjectionKey([]);

const loadedRelationsByDatasetId = new Map<
  string,
  {
    columns: readonly string[] | "all";
    staleAt: number | undefined;
    projectionKey: string | undefined;
  }
>();

const reloadRequiredDatasetIds = new Set<string>();

DatasetDuckDbCoordinator.onPublicSnapshotDatasetOwnerSet?.((datasetId) => {
  reloadRequiredDatasetIds.delete(datasetId);
});

function _remember(
  options: Readonly<{
    datasetId: Dataset.Id;
    columns: readonly string[] | "all";
    staleAt: number | undefined;
    projectionKey?: string;
  }>,
): void {
  reloadRequiredDatasetIds.delete(options.datasetId);
  loadedRelationsByDatasetId.set(options.datasetId, {
    columns: normalizeColumns(options.columns),
    staleAt: options.staleAt,
    projectionKey: options.projectionKey,
  });
}

function _forget(datasetId: Dataset.Id): void {
  loadedRelationsByDatasetId.delete(datasetId);
}

function _markReloadRequired(datasetId: Dataset.Id): void {
  loadedRelationsByDatasetId.delete(datasetId);
  reloadRequiredDatasetIds.add(datasetId);
}

function _clearReloadRequired(datasetId: Dataset.Id): void {
  reloadRequiredDatasetIds.delete(datasetId);
}

function _isReloadRequired(datasetId: Dataset.Id): boolean {
  return reloadRequiredDatasetIds.has(datasetId);
}

function _getRecordedDatasetIds(): Dataset.Id[] {
  return Array.from(loadedRelationsByDatasetId.keys()) as Dataset.Id[];
}

function _getColumns(
  datasetId: Dataset.Id,
): readonly string[] | "all" | undefined {
  return loadedRelationsByDatasetId.get(datasetId)?.columns;
}

function _isStale(
  options: Readonly<{ datasetId: Dataset.Id; now: number }>,
): boolean {
  const staleAt = loadedRelationsByDatasetId.get(options.datasetId)?.staleAt;
  return !isFreshAt({ staleAt, now: options.now });
}

function _isProjectionCurrent(
  options: Readonly<{ datasetId: Dataset.Id; projectionKey: string }>,
): boolean {
  if (reloadRequiredDatasetIds.has(options.datasetId)) {
    return false;
  }
  const loaded = loadedRelationsByDatasetId.get(options.datasetId);
  if (loaded === undefined) {
    // Loaded outside this recorder, such as by an upload's transcode, which
    // loads the table as stored.
    return options.projectionKey === EMPTY_PROJECTION_KEY;
  }
  return (
    loaded.projectionKey === undefined ||
    loaded.projectionKey === options.projectionKey
  );
}

function _getEarliestStaleAt(
  datasetIds: readonly string[],
): number | undefined {
  const staleAts = datasetIds.flatMap((datasetId) => {
    const staleAt = loadedRelationsByDatasetId.get(datasetId)?.staleAt;
    return staleAt === undefined ? [] : [staleAt];
  });
  return staleAts.length === 0 ? undefined : Math.min(...staleAts);
}

function _clear(): void {
  loadedRelationsByDatasetId.clear();
  reloadRequiredDatasetIds.clear();
}

/**
 * This process's record of each dataset's rows currently loaded into DuckDB:
 * which columns they hold, when they go stale, and which projection their
 * view was built with.
 */
export const QueryableRelationColumns = {
  /**
   * Records the column set currently loaded into DuckDB for this dataset,
   * the epoch ms from which those rows are stale (`undefined` for rows that
   * never go stale), and the projection key its view was built with
   * (`undefined` for a `stored` session's load, which has no projection).
   */
  remember: _remember,

  /** Drops the recorded column set for this dataset, if any. */
  forget: _forget,

  /**
   * Invalidates any recorded projection and requires a full reload before a
   * still-resident DuckDB view can be served again.
   */
  markReloadRequired: _markReloadRequired,

  /** Clears a pending forced-reload marker after a safe drop or replacement. */
  clearReloadRequired: _clearReloadRequired,

  /** Returns whether this dataset must reload before reuse. */
  isReloadRequired: _isReloadRequired,

  /** Returns every dataset ID currently recorded in this process. */
  getRecordedDatasetIds: _getRecordedDatasetIds,

  /**
   * The column set last loaded into DuckDB for this dataset, or `undefined`
   * when this process has not loaded it.
   */
  getColumns: _getColumns,

  /**
   * Whether the rows loaded into DuckDB for this dataset are stale at `now`,
   * in epoch ms. A relation this process did not record never is.
   */
  isStale: _isStale,

  /**
   * Whether this dataset's view was built with `projectionKey`. A view
   * recorded without a key is current. A view this process did not record,
   * such as a table an upload's transcode loaded, holds the dataset as
   * stored, so it is current only while `projectionKey` asks for no renames,
   * casts, or conversions. Otherwise it is rebuilt, so a dataset converted
   * in the session that uploaded it shows the conversion.
   */
  isProjectionCurrent: _isProjectionCurrent,

  /**
   * The earliest epoch ms at which any of these datasets' loaded rows go
   * stale, or `undefined` when none does. A virtual dataset's rows go stale
   * with the rows it was built from.
   */
  getEarliestStaleAt: _getEarliestStaleAt,

  /** Forgets every recorded queryable column set. */
  clear: _clear,
};
