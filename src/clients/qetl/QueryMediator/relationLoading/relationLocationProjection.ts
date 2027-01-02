/**
 * Location-join coverage checks, Parquet load context selection, and
 * sidecar projection recording helpers used by `loadRelationBytes`.
 */

import { coversColumns } from "$/models/relations/RelationCacheKey/RelationCacheKey";
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { LocationProjectionKey } from "@/clients/qetl/QueryMediator/datasetLocations/LocationProjectionKey/LocationProjectionKey";
import { QueryableRelationColumns } from "@/clients/qetl/QueryMediator/QueryableRelationColumns/QueryableRelationColumns";
import { UNREAD_PROJECTION_KEY } from "@/clients/qetl/QueryMediator/relationLoading/getColumnReplacementsFromColumns/getColumnReplacementsFromColumns";
import { isVirtualDefinitionKind } from "@/clients/qetl/QueryMediator/relationLoading/getVirtualRelationDefinitions/getVirtualRelationDefinitions";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DuckDbLocationLoadStatus } from "@/clients/DuckDbClient/DuckDbClient.types";
import type { DuckDbLocationJoin } from "@/clients/DuckDbClient/duckDbClientOperations";
import type { ParquetLoadCheckContext } from "@/clients/DuckDbClient/ParquetLoadContext/ParquetLoadContext";
import type { LocationReadScopeTicket } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import type {
  DatasetLocationsCatalog,
  DatasetLocationState,
} from "@/clients/qetl/QueryMediator/datasetLocations/loadDatasetLocations/loadDatasetLocations";
import type {
  AcquiredRelationBytes,
  LoadedColumnReplacements,
  WorkspaceRunnerAuthorization,
} from "@/clients/qetl/QueryMediator/QueryMediator.types";

/** Resolved location join metadata covered by a relation's physical columns. */
export type CoveredLocationJoin = Readonly<{
  locationJoin: DuckDbLocationJoin;
  requiredInputColumns: readonly string[];
}>;

/** Catalog and scope context used to record loaded relation projections. */
export type LocationLoadProjectionContext = Readonly<{
  columnReplacements: LoadedColumnReplacements | undefined;
  datasetLocations?: DatasetLocationsCatalog;
  locationReadScopeTicketsByDatasetId?: Readonly<
    Record<string, LocationReadScopeTicket>
  >;
  workspaceAuthorization?: WorkspaceRunnerAuthorization;
}>;

/** Inputs to {@link recordLoadedRelation}. */
export type RecordLoadedRelationOptions = Readonly<{
  coveredJoin: CoveredLocationJoin | undefined;
  projectionContext: LocationLoadProjectionContext;
  locationLoadStatus: DuckDbLocationLoadStatus | undefined;
  relation: AcquiredRelationBytes;
}>;

type RecordedProjectionKeyOptions = Readonly<{
  coveredJoin: CoveredLocationJoin | undefined;
  datasetId: Dataset.Id;
  projectionContext: LocationLoadProjectionContext;
  locationLoadStatus: DuckDbLocationLoadStatus | undefined;
}>;

function _getProjectionLoadState(
  options: Readonly<{
    coveredJoin: CoveredLocationJoin | undefined;
    locationLoadStatus: DuckDbLocationLoadStatus | undefined;
  }>,
): "missing-inputs" | "joined" | "unjoined" {
  if (options.locationLoadStatus === "missing-inputs") {
    return "missing-inputs";
  }
  return options.coveredJoin !== undefined ? "joined" : "unjoined";
}

function _getRecordedProjectionKey(
  options: RecordedProjectionKeyOptions,
): string | undefined {
  const { coveredJoin, datasetId, projectionContext, locationLoadStatus } =
    options;
  if (projectionContext.columnReplacements === undefined) {
    return undefined;
  }
  const baseProjectionKey =
    projectionContext.columnReplacements.projectionKeyByDatasetId[datasetId];
  const locationState =
    projectionContext.datasetLocations?.stateByDatasetId[datasetId];
  if (locationState === undefined) {
    return locationLoadStatus === "missing-inputs"
      ? UNREAD_PROJECTION_KEY
      : (baseProjectionKey ?? UNREAD_PROJECTION_KEY);
  }
  const ticket =
    projectionContext.locationReadScopeTicketsByDatasetId?.[datasetId];
  const workspaceEpoch =
    projectionContext.workspaceAuthorization?.workspaceEpoch ??
    (ticket === undefined
      ? undefined
      : LocationReadScope.getWorkspaceEpoch(ticket.workspaceId));
  return (
    LocationProjectionKey.fromDatasetSnapshot({
      baseProjectionKey,
      locationState,
      binding:
        projectionContext.datasetLocations?.bindingByDatasetId[datasetId],
      stamp: projectionContext.datasetLocations?.stampByDatasetId[datasetId],
      ticket,
      workspaceEpoch,
      loadState: _getProjectionLoadState({
        coveredJoin,
        locationLoadStatus,
      }),
    }) ?? UNREAD_PROJECTION_KEY
  );
}

function _updateJoinedTracking(
  options: Readonly<{
    datasetId: Dataset.Id;
    ticket: LocationReadScopeTicket | undefined;
    wasJoined: boolean;
  }>,
): void {
  if (options.wasJoined && options.ticket !== undefined) {
    LocationReadScope.trackJoinedDataset({
      datasetId: options.datasetId,
      ticket: options.ticket,
    });
    return;
  }
  if (!options.wasJoined) {
    LocationReadScope.untrackJoinedDataset(options.datasetId);
  }
}

/**
 * Returns the dataset's location join when its loaded physical columns cover
 * every ordered address input column, or `undefined` otherwise.
 */
export function getCoveredLocationJoin(
  options: Readonly<{
    datasetId: Dataset.Id;
    datasetLocations: DatasetLocationsCatalog | undefined;
    loadedColumns: readonly string[] | "all";
  }>,
): CoveredLocationJoin | undefined {
  const { datasetId, datasetLocations, loadedColumns } = options;
  if (datasetLocations === undefined) {
    return undefined;
  }
  const locationJoin = datasetLocations.locationJoinByDatasetId[datasetId];
  const locationColumns =
    datasetLocations.locationColumnsByDatasetId[datasetId];
  if (
    locationJoin === undefined ||
    locationColumns === undefined ||
    locationColumns.addressColumnOriginalNames.length === 0 ||
    !coversColumns(loadedColumns, locationColumns.addressColumnOriginalNames)
  ) {
    return undefined;
  }
  return {
    locationJoin,
    requiredInputColumns: locationColumns.addressColumnOriginalNames,
  };
}

/**
 * Builds the `ParquetLoadContext` check metadata for a dataset load when
 * physical header verification is needed.
 */
export function getParquetLoadCheckContext(
  options: Readonly<{
    coveredJoin: CoveredLocationJoin | undefined;
    locationState: DatasetLocationState | undefined;
  }>,
): ParquetLoadCheckContext | undefined {
  if (options.coveredJoin !== undefined) {
    return {
      checkStoredHeaders: true,
      requiredLocationInputColumns: options.coveredJoin.requiredInputColumns,
    };
  }
  if (
    options.locationState === "unread-settings" ||
    options.locationState === "unread-rows" ||
    options.locationState === "broken"
  ) {
    return { checkStoredHeaders: true };
  }
  return undefined;
}

/**
 * Updates `LocationReadScope` joined tracking and records the loaded relation's
 * columns, freshness, composed projection key, optional scope ticket, and, for
 * a virtual dataset, the sources its rows were read from.
 */
export function recordLoadedRelation(
  options: RecordLoadedRelationOptions,
): void {
  const { coveredJoin, projectionContext, locationLoadStatus, relation } =
    options;
  const ticket =
    projectionContext.locationReadScopeTicketsByDatasetId?.[relation.datasetId];
  const locationState =
    projectionContext.datasetLocations?.stateByDatasetId[relation.datasetId];
  _updateJoinedTracking({
    datasetId: relation.datasetId,
    ticket,
    wasJoined:
      coveredJoin !== undefined && locationLoadStatus !== "missing-inputs",
  });
  QueryableRelationColumns.remember({
    datasetId: relation.datasetId,
    columns: relation.columns,
    staleAt: relation.staleAt,
    projectionKey: _getRecordedProjectionKey({
      coveredJoin,
      datasetId: relation.datasetId,
      projectionContext,
      locationLoadStatus,
    }),
    locationTicket:
      locationState !== undefined && locationState !== "unbound"
        ? ticket
        : undefined,
    locationJoinState:
      locationState === "ready"
        ? _getProjectionLoadState({ coveredJoin, locationLoadStatus })
        : undefined,
    virtualSources: isVirtualDefinitionKind(relation.definition?.kind)
      ? (relation.locationSources ?? "unverified")
      : undefined,
  });
}
