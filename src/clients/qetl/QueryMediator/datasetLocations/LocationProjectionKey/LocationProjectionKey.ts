import { match } from "ts-pattern";
import { coversColumns } from "$/models/relations/RelationCacheKey/RelationCacheKey";
import { getGeocodingBindingRevision } from "@/clients/qetl/QueryMediator/CatalogReads/LocationSnapshots/locationSnapshotValidation";
import { UNREAD_LOCATIONS_STAMP } from "@/clients/qetl/QueryMediator/datasetLocations/LocationLookup/LocationLookup";
import { UNREAD_PROJECTION_KEY } from "@/clients/qetl/QueryMediator/relationLoading/getColumnReplacementsFromColumns/getColumnReplacementsFromColumns";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetGeocodingBinding } from "$/models/datasets/DatasetGeocodingBinding/DatasetGeocodingBinding";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { LocationReadScopeTicket } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope.types";
import type {
  DatasetLocationsCatalog,
  DatasetLocationState,
} from "@/clients/qetl/QueryMediator/datasetLocations/loadDatasetLocations/loadDatasetLocations";
import type { LoadedColumnReplacements } from "@/clients/qetl/QueryMediator/QueryMediator.types";

const LOCATION_PROJECTION_KEY_PREFIX = "ava-location-projection:";

/** Effective DuckDB location load state captured in a projection key. */
export type LocationProjectionLoadState =
  | "joined"
  | "unjoined"
  | "missing-inputs"
  | "unread-settings"
  | "broken"
  | "unread-rows";

/** Inputs for composing a deterministic dataset location projection key. */
export type LocationProjectionKeyOptions = Readonly<{
  baseProjectionKey: string | undefined;
  locationState: DatasetLocationState | undefined;
  binding: Readonly<DatasetGeocodingBinding.T> | undefined;
  stamp: string | undefined;
  ticket: Readonly<LocationReadScopeTicket> | undefined;
  workspaceEpoch: number | undefined;
  loadState: LocationProjectionLoadState | undefined;
}>;

type ScopeTuple =
  | readonly [string, string, number, number, number, string]
  | "unscoped";

function _buildScopeTuple(
  options: Readonly<{
    ticket: Readonly<LocationReadScopeTicket> | undefined;
    workspaceEpoch: number | undefined;
  }>,
): ScopeTuple {
  const { ticket, workspaceEpoch } = options;
  if (ticket === undefined) {
    return "unscoped";
  }
  return [
    ticket.userId,
    ticket.workspaceId,
    ticket.sessionGeneration,
    workspaceEpoch ?? 0,
    ticket.datasetEpoch,
    ticket.platform,
  ] as const;
}

function _buildLocationTupleParts(
  options: LocationProjectionKeyOptions &
    Readonly<{
      locationState: Exclude<DatasetLocationState, "unbound">;
    }>,
): readonly [string, string, LocationProjectionLoadState] {
  const bindingRevision = getGeocodingBindingRevision(options.binding);
  return match(options.locationState)
    .with("unread-settings", () => {
      return [
        "unread-settings",
        "unread-settings",
        "unread-settings",
      ] as const;
    })
    .with("broken", () => {
      return [bindingRevision ?? "broken", "broken", "broken"] as const;
    })
    .with("unread-rows", () => {
      return [
        bindingRevision ?? "unread-rows",
        options.stamp ?? UNREAD_LOCATIONS_STAMP,
        "unread-rows",
      ] as const;
    })
    .with("ready", () => {
      return [
        bindingRevision ?? "unread-settings",
        options.stamp ?? UNREAD_LOCATIONS_STAMP,
        options.loadState ?? "unjoined",
      ] as const;
    })
    .exhaustive();
}

function _fromDatasetSnapshot(
  options: LocationProjectionKeyOptions,
): string | undefined {
  const { baseProjectionKey, locationState } = options;
  if (locationState === undefined) {
    return baseProjectionKey;
  }
  if (locationState === "unbound") {
    return baseProjectionKey ?? UNREAD_PROJECTION_KEY;
  }
  const resolvedBaseKey = baseProjectionKey ?? UNREAD_PROJECTION_KEY;
  const scopeTuple = _buildScopeTuple({
    ticket: options.ticket,
    workspaceEpoch: options.workspaceEpoch,
  });
  const [bindingRevision, stamp, loadState] = _buildLocationTupleParts({
    ...options,
    locationState,
  });
  return `${LOCATION_PROJECTION_KEY_PREFIX}${JSON.stringify([
    resolvedBaseKey,
    scopeTuple,
    bindingRevision,
    stamp,
    loadState,
  ])}`;
}

function _isLocationKey(projectionKey: string | undefined): boolean {
  return (
    projectionKey !== undefined &&
    projectionKey.startsWith(LOCATION_PROJECTION_KEY_PREFIX)
  );
}

/** Inputs for building per-dataset projection keys for `probeRelationCache`. */
export type BuildProbeProjectionKeysOptions = Readonly<{
  columnReplacements: LoadedColumnReplacements | undefined;
  datasetIds: readonly Dataset.Id[];
  locations: DatasetLocationsCatalog;
  ticketsByDatasetId: Readonly<Record<string, LocationReadScopeTicket>>;
  workspaceEpoch: number | undefined;
  getLoadedColumns: (
    datasetId: Dataset.Id,
  ) => readonly string[] | "all" | undefined;
  getWorkspaceEpoch: (workspaceId: Workspace.Id) => number;
}>;

function _getExpectedProbeLoadState(
  options: Readonly<{
    datasetId: Dataset.Id;
    locations: DatasetLocationsCatalog;
    getLoadedColumns: (
      datasetId: Dataset.Id,
    ) => readonly string[] | "all" | undefined;
  }>,
): "joined" | "unjoined" | undefined {
  const { datasetId, locations, getLoadedColumns } = options;
  if (locations.stateByDatasetId[datasetId] !== "ready") {
    return undefined;
  }
  const addressColumns =
    locations.locationColumnsByDatasetId[datasetId]?.addressColumnOriginalNames;
  const loadedColumns = getLoadedColumns(datasetId) ?? "all";
  return addressColumns !== undefined &&
    addressColumns.length > 0 &&
    coversColumns(loadedColumns, addressColumns)
    ? "joined"
    : "unjoined";
}

function _fromCatalogForProbe(
  options: BuildProbeProjectionKeysOptions,
): Readonly<Record<string, string>> | undefined {
  const { columnReplacements, datasetIds, locations, ticketsByDatasetId } =
    options;
  if (columnReplacements === undefined) {
    return undefined;
  }
  return Object.fromEntries(
    datasetIds.flatMap((datasetId) => {
      const ticket = ticketsByDatasetId[datasetId];
      const key = _fromDatasetSnapshot({
        baseProjectionKey:
          columnReplacements.projectionKeyByDatasetId[datasetId],
        locationState: locations.stateByDatasetId[datasetId],
        binding: locations.bindingByDatasetId[datasetId],
        stamp: locations.stampByDatasetId[datasetId],
        ticket,
        workspaceEpoch:
          options.workspaceEpoch ??
          (ticket === undefined
            ? undefined
            : options.getWorkspaceEpoch(ticket.workspaceId)),
        loadState: _getExpectedProbeLoadState({
          datasetId,
          locations,
          getLoadedColumns: options.getLoadedColumns,
        }),
      });
      return key === undefined ? [] : [[datasetId, key] as const];
    }),
  );
}

/**
 * Composes and recognizes deterministic location projection keys from a
 * dataset's base replacement key, active scope generation, binding revision,
 * found-location stamp, and load state.
 *
 * Used by `queryRunnerRelationLoading`, `loadRelationBytes`, and
 * `QueryableRelationColumns` so DuckDB cache probes and remembered projections
 * agree on every location transition while leaving confirmed-unbound base keys
 * unchanged.
 */
export const LocationProjectionKey = {
  /** Builds the projection key for one dataset's current location snapshot. */
  fromDatasetSnapshot: _fromDatasetSnapshot,
  /** Builds per-dataset projection keys for `probeRelationCache`. */
  fromCatalogForProbe: _fromCatalogForProbe,
  /** Reports whether `projectionKey` is a composed location projection key. */
  isLocationKey: _isLocationKey,
};
