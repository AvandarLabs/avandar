import { makeIdLookupRecord } from "@avandar/utils";
import { coversColumns } from "$/models/relations/RelationCacheKey/RelationCacheKey";
import { DuckDbClient } from "@/clients/DuckDbClient/DuckDbClient";
import { ParquetLoadContext } from "@/clients/DuckDbClient/ParquetLoadContext/ParquetLoadContext";
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { LocationProjectionKey } from "@/clients/qetl/QueryMediator/datasetLocations/LocationProjectionKey/LocationProjectionKey";
import { QueryableRelationColumns } from "@/clients/qetl/QueryMediator/QueryableRelationColumns/QueryableRelationColumns";
import {
  assertQueryScopeCurrent,
  getQueryScopeErrorIfObsolete,
  retireObsoleteDatasetsUnderLease,
} from "@/clients/qetl/QueryMediator/queryScopeGuards";
import { UNREAD_PROJECTION_KEY } from "@/clients/qetl/QueryMediator/relationLoading/getColumnReplacementsFromColumns/getColumnReplacementsFromColumns";
import { writeStoredRelationBytes } from "@/clients/qetl/QueryMediator/relationLoading/storageRelationCacheOps";
import { Logger } from "@/utils/Logger";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { PrincipalKey } from "$/models/relations/RelationCacheKey/RelationCacheKey.types";
import type { RelationCachePort } from "$/models/relations/RelationCachePort/RelationCachePort.types";
import type { DatasetDuckDbLease } from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";
import type {
  DuckDbLoadParquetResult,
  DuckDbLocationLoadStatus,
} from "@/clients/DuckDbClient/DuckDbClient.types";
import type {
  DuckDbLoadParquetOptions,
  DuckDbLocationJoin,
} from "@/clients/DuckDbClient/duckDbClientOperations";
import type { ParquetLoadCheckContext } from "@/clients/DuckDbClient/ParquetLoadContext/ParquetLoadContext";
import type { LocationReadScopeTicket } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import type {
  DatasetLocationsCatalog,
  DatasetLocationState,
} from "@/clients/qetl/QueryMediator/datasetLocations/loadDatasetLocations/loadDatasetLocations";
import type {
  AcquiredRelationBytes,
  ColumnReplacement,
  LoadedColumnReplacements,
  WorkspaceRunnerAuthorization,
} from "@/clients/qetl/QueryMediator/QueryMediator.types";
import type { ILogger } from "@avandar/logger";

/** Input to {@link loadRelationBytes}. */
export type LoadRelationBytesOptions = {
  /**
   * The catalog's replacements and projection keys for the query's datasets,
   * or undefined for a `stored` session, whose relations load as their
   * Parquet holds them.
   */
  columnReplacements: LoadedColumnReplacements | undefined;
  /** Validated per-dataset location metadata for workspace catalog loads. */
  datasetLocations?: DatasetLocationsCatalog;
  /** Verified per-dataset scope tickets for tracking joined DuckDB views. */
  locationReadScopeTicketsByDatasetId?: Readonly<
    Record<string, LocationReadScopeTicket>
  >;
  /** Verified workspace session identity for mid-flight scope rechecks. */
  workspaceAuthorization?: WorkspaceRunnerAuthorization;
  relations: readonly AcquiredRelationBytes[];
  relationsToStore: readonly AcquiredRelationBytes[];
  datasetDuckDbLease: DatasetDuckDbLease;
  relationCache: RelationCachePort;
  principalKey: PrincipalKey;
};

type CoveredLocationJoin = Readonly<{
  locationJoin: DuckDbLocationJoin;
  requiredInputColumns: readonly string[];
}>;

const _relationLogger: ILogger = Logger.appendName("QetlRelations");

function _isReplacementInLoadedRelation(
  options: Readonly<{
    loadedColumns: readonly string[] | "all";
    replacement: Readonly<ColumnReplacement>;
  }>,
): boolean {
  const { loadedColumns, replacement } = options;
  return (
    loadedColumns === "all" ||
    loadedColumns.includes(replacement.originalName) ||
    (replacement.alias !== undefined &&
      loadedColumns.includes(replacement.alias))
  );
}

function _getRecordedProjectionKey(
  options: Readonly<{
    coveredJoin: CoveredLocationJoin | undefined;
    datasetId: Dataset.Id;
    loadOptions: Readonly<LoadRelationBytesOptions>;
    locationLoadStatus: DuckDbLocationLoadStatus | undefined;
  }>,
): string | undefined {
  const { coveredJoin, datasetId, loadOptions, locationLoadStatus } = options;
  if (loadOptions.columnReplacements === undefined) {
    return undefined;
  }
  const baseProjectionKey =
    loadOptions.columnReplacements.projectionKeyByDatasetId[datasetId];
  const locationState =
    loadOptions.datasetLocations?.stateByDatasetId[datasetId];
  if (locationState === undefined) {
    return locationLoadStatus === "missing-inputs"
      ? UNREAD_PROJECTION_KEY
      : (baseProjectionKey ?? UNREAD_PROJECTION_KEY);
  }
  const ticket = loadOptions.locationReadScopeTicketsByDatasetId?.[datasetId];
  const workspaceEpoch =
    loadOptions.workspaceAuthorization?.workspaceEpoch ??
    (ticket === undefined
      ? undefined
      : LocationReadScope.getWorkspaceEpoch(ticket.workspaceId));
  return (
    LocationProjectionKey.fromDatasetSnapshot({
      baseProjectionKey,
      locationState,
      binding: loadOptions.datasetLocations?.bindingByDatasetId[datasetId],
      stamp: loadOptions.datasetLocations?.stampByDatasetId[datasetId],
      ticket,
      workspaceEpoch,
      loadState:
        locationLoadStatus === "missing-inputs"
          ? "missing-inputs"
          : coveredJoin !== undefined
            ? "joined"
            : "unjoined",
    }) ?? UNREAD_PROJECTION_KEY
  );
}

function _getCoveredLocationJoin(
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

function _getParquetLoadCheckContext(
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
    options.locationState === "broken"
  ) {
    return { checkStoredHeaders: true };
  }
  return undefined;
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

function _buildParquetLoadOptions(
  options: Readonly<{
    coveredJoin: CoveredLocationJoin | undefined;
    loadOptions: Readonly<LoadRelationBytesOptions>;
    relation: AcquiredRelationBytes;
  }>,
): DuckDbLoadParquetOptions {
  const { coveredJoin, loadOptions, relation } = options;
  const replacements =
    loadOptions.columnReplacements?.replacementsByDatasetId[
      relation.datasetId
    ] ?? [];
  return {
    tableName: relation.datasetId,
    blob: relation.parquetBlob,
    datasetDuckDbLease: loadOptions.datasetDuckDbLease,
    columnReplacements: makeIdLookupRecord(
      replacements.filter((replacement) => {
        return _isReplacementInLoadedRelation({
          loadedColumns: relation.columns,
          replacement,
        });
      }),
      { key: "originalName" },
    ),
    ...(coveredJoin === undefined
      ? {}
      : { locationJoin: coveredJoin.locationJoin }),
  };
}

async function _runScopedParquetLoad(
  options: Readonly<{
    checkContext: ParquetLoadCheckContext | undefined;
    datasetDuckDbLease: DatasetDuckDbLease;
    parquetOptions: Readonly<DuckDbLoadParquetOptions>;
    tableName: Dataset.Id;
  }>,
): Promise<DuckDbLoadParquetResult> {
  if (options.checkContext === undefined) {
    return await DuckDbClient.loadParquet(options.parquetOptions);
  }
  return await ParquetLoadContext.runWithContext(
    {
      datasetDuckDbLease: options.datasetDuckDbLease,
      tableName: options.tableName,
      context: options.checkContext,
    },
    () => {
      return DuckDbClient.loadParquet(options.parquetOptions);
    },
  );
}

function _recordLoadedRelation(
  options: Readonly<{
    coveredJoin: CoveredLocationJoin | undefined;
    loadOptions: Readonly<LoadRelationBytesOptions>;
    locationLoadStatus: DuckDbLocationLoadStatus | undefined;
    relation: AcquiredRelationBytes;
  }>,
): void {
  const { coveredJoin, loadOptions, locationLoadStatus, relation } = options;
  const ticket =
    loadOptions.locationReadScopeTicketsByDatasetId?.[relation.datasetId];
  const locationState =
    loadOptions.datasetLocations?.stateByDatasetId[relation.datasetId];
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
      loadOptions,
      locationLoadStatus,
    }),
    locationTicket:
      locationState !== undefined && locationState !== "unbound"
        ? ticket
        : undefined,
  });
}

async function _loadSingleRelation(
  options: Readonly<{
    loadOptions: Readonly<LoadRelationBytesOptions>;
    relation: AcquiredRelationBytes;
    touchedDatasetIds: Set<Dataset.Id>;
  }>,
): Promise<readonly [Dataset.Id, DuckDbLocationLoadStatus | undefined]> {
  const { loadOptions, relation, touchedDatasetIds } = options;
  const scopeGuard = {
    workspaceAuthorization: loadOptions.workspaceAuthorization,
    ticketsByDatasetId: loadOptions.locationReadScopeTicketsByDatasetId,
  };
  assertQueryScopeCurrent(scopeGuard);
  const coveredJoin = _getCoveredLocationJoin({
    datasetId: relation.datasetId,
    datasetLocations: loadOptions.datasetLocations,
    loadedColumns: relation.columns,
  });
  touchedDatasetIds.add(relation.datasetId);
  const loadResult = await _runScopedParquetLoad({
    checkContext: _getParquetLoadCheckContext({
      coveredJoin,
      locationState:
        loadOptions.datasetLocations?.stateByDatasetId[relation.datasetId],
    }),
    datasetDuckDbLease: loadOptions.datasetDuckDbLease,
    parquetOptions: _buildParquetLoadOptions({
      coveredJoin,
      loadOptions,
      relation,
    }),
    tableName: relation.datasetId,
  });
  assertQueryScopeCurrent(scopeGuard);
  const locationLoadStatus = loadResult?.locationLoadStatus;
  _recordLoadedRelation({
    coveredJoin,
    loadOptions,
    locationLoadStatus,
    relation,
  });
  return [relation.datasetId, locationLoadStatus] as const;
}

type SingleRelationLoadEntry = readonly [
  Dataset.Id,
  DuckDbLocationLoadStatus | undefined,
];

function _collectLoadedLocationStatuses(
  settled: ReadonlyArray<PromiseSettledResult<SingleRelationLoadEntry>>,
): Record<string, DuckDbLocationLoadStatus> {
  const firstFailure = settled.find((entry): entry is PromiseRejectedResult => {
    return entry.status === "rejected";
  });
  if (firstFailure !== undefined) {
    throw firstFailure.reason;
  }
  return Object.fromEntries(
    settled.flatMap((entry) => {
      if (entry.status !== "fulfilled") {
        return [];
      }
      const [datasetId, status] = entry.value;
      return status === undefined ? [] : [[datasetId, status] as const];
    }),
  );
}

/**
 * Writes newly acquired relations to the storage tier and loads every relation
 * into the queryable tier, attaching location joins only when physical bytes
 * cover every ordered address input column and retiring obsolete views under
 * the existing lease if scope changes mid-flight.
 *
 * Called by `RelationLoading.loadRelationBytes` during query execution.
 */
export async function loadRelationBytes(
  options: Readonly<LoadRelationBytesOptions>,
): Promise<Record<string, DuckDbLocationLoadStatus>> {
  const scopeGuard = {
    workspaceAuthorization: options.workspaceAuthorization,
    ticketsByDatasetId: options.locationReadScopeTicketsByDatasetId,
  };
  assertQueryScopeCurrent(scopeGuard);
  await writeStoredRelationBytes({ ...options, logger: _relationLogger });
  const touchedDatasetIds = new Set<Dataset.Id>();
  const settled = await Promise.allSettled(
    options.relations.map((relation) => {
      return _loadSingleRelation({
        loadOptions: options,
        relation,
        touchedDatasetIds,
      });
    }),
  );
  const scopeError = getQueryScopeErrorIfObsolete(scopeGuard);
  if (scopeError !== undefined) {
    await retireObsoleteDatasetsUnderLease({
      ...scopeGuard,
      datasetIds: Array.from(touchedDatasetIds),
      datasetDuckDbLease: options.datasetDuckDbLease,
    });
    throw scopeError;
  }
  return _collectLoadedLocationStatuses(settled);
}
