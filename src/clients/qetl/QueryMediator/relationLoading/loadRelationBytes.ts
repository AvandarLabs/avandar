import { makeIdLookupRecord } from "@avandar/utils";
import { DuckDbClient } from "@/clients/DuckDbClient/DuckDbClient";
import { ParquetLoadContext } from "@/clients/DuckDbClient/ParquetLoadContext/ParquetLoadContext";
import {
  assertLocationSnapshotsCurrent,
  assertQueryScopeCurrent,
  getObsoleteSnapshotDatasetIds,
  getQueryScopeErrorIfObsolete,
  LocationSnapshotObsoleteError,
  markSnapshotObsoleteErrorRetired,
  retireObsoleteDatasetsUnderLease,
} from "@/clients/qetl/QueryMediator/queryScopeGuards";
import {
  getCoveredLocationJoin,
  getParquetLoadCheckContext,
  recordLoadedRelation,
} from "@/clients/qetl/QueryMediator/relationLoading/relationLocationProjection";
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
import type { DuckDbLoadParquetOptions } from "@/clients/DuckDbClient/duckDbClientOperations";
import type { ParquetLoadCheckContext } from "@/clients/DuckDbClient/ParquetLoadContext/ParquetLoadContext";
import type { LocationReadScopeTicket } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import type { DatasetLocationsCatalog } from "@/clients/qetl/QueryMediator/datasetLocations/loadDatasetLocations/loadDatasetLocations";
import type {
  AcquiredRelationBytes,
  ColumnReplacement,
  LoadedColumnReplacements,
  WorkspaceRunnerAuthorization,
} from "@/clients/qetl/QueryMediator/QueryMediator.types";
import type { CoveredLocationJoin } from "@/clients/qetl/QueryMediator/relationLoading/relationLocationProjection";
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

type SingleRelationLoadEntry = readonly [
  Dataset.Id,
  DuckDbLocationLoadStatus | undefined,
];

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

type LoadSingleRelationOptions = Readonly<{
  loadOptions: Readonly<LoadRelationBytesOptions>;
  relation: AcquiredRelationBytes;
  touchedDatasetIds: Set<Dataset.Id>;
  uncommittedDatasetIds: Set<Dataset.Id>;
}>;

function _getRelationProofMap(
  options: Readonly<{
    datasetId: Dataset.Id;
    datasetLocations: DatasetLocationsCatalog | undefined;
  }>,
) {
  const proofs =
    options.datasetLocations?.snapshotProofsByDatasetId?.[options.datasetId];
  return proofs === undefined ? undefined : { [options.datasetId]: proofs };
}

async function _executeParquetLoadForRelation(
  options: Readonly<{
    coveredJoin: CoveredLocationJoin | undefined;
    loadOptions: Readonly<LoadRelationBytesOptions>;
    relation: AcquiredRelationBytes;
  }>,
): Promise<DuckDbLoadParquetResult> {
  const { coveredJoin, loadOptions, relation } = options;
  return await _runScopedParquetLoad({
    checkContext: getParquetLoadCheckContext({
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
}

async function _loadSingleRelation(
  options: LoadSingleRelationOptions,
): Promise<SingleRelationLoadEntry> {
  const { loadOptions, relation, touchedDatasetIds, uncommittedDatasetIds } =
    options;
  const scopeGuard = {
    workspaceAuthorization: loadOptions.workspaceAuthorization,
    ticketsByDatasetId: loadOptions.locationReadScopeTicketsByDatasetId,
  };
  const relationProofMap = _getRelationProofMap({
    datasetId: relation.datasetId,
    datasetLocations: loadOptions.datasetLocations,
  });
  assertQueryScopeCurrent(scopeGuard);
  assertLocationSnapshotsCurrent(relationProofMap);
  const coveredJoin = getCoveredLocationJoin({
    datasetId: relation.datasetId,
    datasetLocations: loadOptions.datasetLocations,
    loadedColumns: relation.columns,
  });
  touchedDatasetIds.add(relation.datasetId);
  uncommittedDatasetIds.add(relation.datasetId);
  const loadResult = await _executeParquetLoadForRelation({
    coveredJoin,
    loadOptions,
    relation,
  });
  assertQueryScopeCurrent(scopeGuard);
  assertLocationSnapshotsCurrent(relationProofMap);
  const locationLoadStatus = loadResult?.locationLoadStatus;
  recordLoadedRelation({
    coveredJoin,
    projectionContext: loadOptions,
    locationLoadStatus,
    relation,
  });
  uncommittedDatasetIds.delete(relation.datasetId);
  return [relation.datasetId, locationLoadStatus] as const;
}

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

async function _assertInitialSnapshotsOrRetire(
  options: Readonly<{
    loadOptions: Readonly<LoadRelationBytesOptions>;
    scopeGuard: Readonly<{
      workspaceAuthorization?: WorkspaceRunnerAuthorization;
      ticketsByDatasetId?: Readonly<Record<string, LocationReadScopeTicket>>;
    }>;
  }>,
): Promise<void> {
  const initialObsoleteIds = getObsoleteSnapshotDatasetIds(
    options.loadOptions.datasetLocations?.snapshotProofsByDatasetId,
  );
  if (initialObsoleteIds.length === 0) {
    return;
  }
  await retireObsoleteDatasetsUnderLease({
    ...options.scopeGuard,
    datasetIds: initialObsoleteIds,
    obsoleteSnapshotDatasetIds: initialObsoleteIds,
    datasetDuckDbLease: options.loadOptions.datasetDuckDbLease,
  });
  throw markSnapshotObsoleteErrorRetired(
    new LocationSnapshotObsoleteError(initialObsoleteIds),
  );
}

type RetireAndThrowIfObsoleteAfterLoadOptions = Readonly<{
  loadOptions: Readonly<LoadRelationBytesOptions>;
  scopeGuard: Readonly<{
    workspaceAuthorization?: WorkspaceRunnerAuthorization;
    ticketsByDatasetId?: Readonly<Record<string, LocationReadScopeTicket>>;
  }>;
  touchedDatasetIds: ReadonlySet<Dataset.Id>;
  uncommittedDatasetIds: ReadonlySet<Dataset.Id>;
  settled: ReadonlyArray<PromiseSettledResult<SingleRelationLoadEntry>>;
}>;

async function _retireAndThrowIfObsoleteAfterLoad(
  options: RetireAndThrowIfObsoleteAfterLoadOptions,
): Promise<void> {
  const scopeError = getQueryScopeErrorIfObsolete(options.scopeGuard);
  const obsoleteSnapshotDatasetIds = getObsoleteSnapshotDatasetIds(
    options.loadOptions.datasetLocations?.snapshotProofsByDatasetId,
  );
  const hasFailure = options.settled.some((entry) => {
    return entry.status === "rejected";
  });
  if (
    scopeError === undefined &&
    obsoleteSnapshotDatasetIds.length === 0 &&
    (!hasFailure || options.uncommittedDatasetIds.size === 0)
  ) {
    return;
  }
  await retireObsoleteDatasetsUnderLease({
    ...options.scopeGuard,
    datasetIds: Array.from(options.touchedDatasetIds),
    uncommittedDatasetIds: Array.from(options.uncommittedDatasetIds),
    obsoleteSnapshotDatasetIds,
    datasetDuckDbLease: options.loadOptions.datasetDuckDbLease,
  });
  if (scopeError !== undefined) {
    throw scopeError;
  }
  if (obsoleteSnapshotDatasetIds.length > 0) {
    throw markSnapshotObsoleteErrorRetired(
      new LocationSnapshotObsoleteError(obsoleteSnapshotDatasetIds),
    );
  }
}

/**
 * Writes newly acquired relations to the storage tier and loads every relation
 * into the queryable tier, attaching location joins only when physical bytes
 * cover every ordered address input column and retiring obsolete or
 * uncommitted views under the existing lease if scope changes or a load fails.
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
  await _assertInitialSnapshotsOrRetire({ loadOptions: options, scopeGuard });
  await writeStoredRelationBytes({ ...options, logger: _relationLogger });
  const touchedDatasetIds = new Set<Dataset.Id>();
  const uncommittedDatasetIds = new Set<Dataset.Id>();
  const settled = await Promise.allSettled(
    options.relations.map((relation) => {
      return _loadSingleRelation({
        loadOptions: options,
        relation,
        touchedDatasetIds,
        uncommittedDatasetIds,
      });
    }),
  );
  await _retireAndThrowIfObsoleteAfterLoad({
    loadOptions: options,
    scopeGuard,
    touchedDatasetIds,
    uncommittedDatasetIds,
    settled,
  });
  return _collectLoadedLocationStatuses(settled);
}
