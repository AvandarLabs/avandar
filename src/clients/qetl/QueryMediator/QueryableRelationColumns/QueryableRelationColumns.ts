import {
  isFreshAt,
  normalizeColumns,
} from "$/models/relations/RelationCacheKey/RelationCacheKey";
import { DatasetDuckDbCoordinator } from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";
import { LocationProjectionKey } from "@/clients/qetl/QueryMediator/datasetLocations/LocationProjectionKey/LocationProjectionKey";
import { getProjectionKey } from "@/clients/qetl/QueryMediator/relationLoading/getColumnReplacementsFromColumns/getColumnReplacementsFromColumns";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { VirtualLocationSource } from "$/models/relations/RelationCachePort/RelationCachePort.types";
import type { LocationReadScopeTicket } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope.types";

/** The key of a dataset loaded with no renames, casts, or conversions. */
const EMPTY_PROJECTION_KEY = getProjectionKey([]);

/** Whether a loaded view carries the location columns its dataset has. */
export type LocationJoinState = "joined" | "unjoined" | "missing-inputs";

/**
 * What a loaded virtual dataset's rows were read from, or `"unverified"` when
 * that is not known for every source.
 */
export type LoadedVirtualSources =
  | readonly VirtualLocationSource[]
  | "unverified";

type LoadedRelationRecord = Readonly<{
  columns: readonly string[] | "all";
  staleAt: number | undefined;
  projectionKey: string | undefined;
  locationTicket: LocationReadScopeTicket | undefined;
  locationJoinState: LocationJoinState | undefined;
  virtualSources: LoadedVirtualSources | undefined;
}>;

const loadedRelationsByDatasetId = new Map<string, LoadedRelationRecord>();

const reloadRequiredDatasetIds = new Set<string>();

DatasetDuckDbCoordinator.onPublicSnapshotDatasetOwnerSet?.((datasetId) => {
  reloadRequiredDatasetIds.delete(datasetId);
});

type RememberLoadedRelationOptions = Readonly<{
  datasetId: Dataset.Id;
  columns: readonly string[] | "all";
  staleAt: number | undefined;
  projectionKey?: string;
  locationTicket?: LocationReadScopeTicket;
  locationJoinState?: LocationJoinState;
  virtualSources?: LoadedVirtualSources;
}>;

function _remember(options: RememberLoadedRelationOptions): void {
  reloadRequiredDatasetIds.delete(options.datasetId);
  loadedRelationsByDatasetId.set(options.datasetId, {
    columns: normalizeColumns(options.columns),
    staleAt: options.staleAt,
    projectionKey: options.projectionKey,
    locationTicket: options.locationTicket,
    locationJoinState: options.locationJoinState,
    virtualSources: options.virtualSources,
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

function _getLocationTicket(
  datasetId: Dataset.Id,
): LocationReadScopeTicket | undefined {
  return loadedRelationsByDatasetId.get(datasetId)?.locationTicket;
}

function _getLocationJoinState(
  datasetId: Dataset.Id,
): LocationJoinState | undefined {
  return loadedRelationsByDatasetId.get(datasetId)?.locationJoinState;
}

function _getVirtualSources(
  datasetId: Dataset.Id,
): LoadedVirtualSources | undefined {
  return loadedRelationsByDatasetId.get(datasetId)?.virtualSources;
}

function _isLocationScoped(datasetId: Dataset.Id): boolean {
  const loaded = loadedRelationsByDatasetId.get(datasetId);
  return (
    loaded !== undefined &&
    (loaded.locationTicket !== undefined ||
      LocationProjectionKey.isLocationKey(loaded.projectionKey))
  );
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
  if (loaded.projectionKey === undefined) {
    return !LocationProjectionKey.isLocationKey(options.projectionKey);
  }
  return loaded.projectionKey === options.projectionKey;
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
   * never go stale), the projection key its view was built with (`undefined`
   * for a `stored` session's load, which has no projection), an optional
   * `locationTicket` for located or degraded workspace views, whether the view
   * carries its dataset's location columns, and, for a virtual dataset, the
   * sources its rows were read from.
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
   * Returns the location scope ticket recorded when this dataset's located or
   * degraded workspace view was loaded, or `undefined` for unbound or stored
   * loads. Read by `probeRelationCache`.
   */
  getLocationTicket: _getLocationTicket,

  /**
   * Whether the loaded view carries the location columns of a dataset with
   * readable location settings, or `undefined` for any other dataset.
   */
  getLocationJoinState: _getLocationJoinState,

  /**
   * The sources a loaded virtual dataset's rows were read from, `"unverified"`
   * when they are not all known, or `undefined` for a dataset this process did
   * not load as a virtual one.
   */
  getVirtualSources: _getVirtualSources,

  /**
   * Reports whether this dataset's loaded view carries a composed location
   * projection or scope ticket, so `probeRelationCache` never skips projection
   * comparison when a caller omits a key.
   */
  isLocationScoped: _isLocationScoped,

  /**
   * Whether the rows loaded into DuckDB for this dataset are stale at `now`,
   * in epoch ms. A relation this process did not record never is.
   */
  isStale: _isStale,

  /**
   * Whether this dataset's view was built with `projectionKey`. A view
   * recorded without a key is current only for non-location projection keys.
   * A view this process did not record, such as a table an upload's transcode
   * loaded, holds the dataset as stored, so it is current only while
   * `projectionKey` asks for no renames, casts, or conversions. Otherwise it
   * is rebuilt, so a dataset converted in the session that uploaded it shows
   * the conversion.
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
