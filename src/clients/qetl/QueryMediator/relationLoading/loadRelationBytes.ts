import { makeIdLookupRecord, promiseMap } from "@avandar/utils";
import { coversColumns } from "$/models/relations/RelationCacheKey/RelationCacheKey";
import { DuckDbClient } from "@/clients/DuckDbClient/DuckDbClient";
import { ParquetLoadContext } from "@/clients/DuckDbClient/ParquetLoadContext/ParquetLoadContext";
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { QueryableRelationColumns } from "@/clients/qetl/QueryMediator/QueryableRelationColumns/QueryableRelationColumns";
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
    columnReplacements: LoadedColumnReplacements | undefined;
    datasetId: Dataset.Id;
    locationLoadStatus: DuckDbLocationLoadStatus | undefined;
  }>,
): string | undefined {
  if (options.columnReplacements === undefined) {
    return undefined;
  }
  if (options.locationLoadStatus === "missing-inputs") {
    return UNREAD_PROJECTION_KEY;
  }
  return (
    options.columnReplacements.projectionKeyByDatasetId[options.datasetId] ??
    UNREAD_PROJECTION_KEY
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
  _updateJoinedTracking({
    datasetId: relation.datasetId,
    ticket:
      loadOptions.locationReadScopeTicketsByDatasetId?.[relation.datasetId],
    wasJoined:
      coveredJoin !== undefined && locationLoadStatus !== "missing-inputs",
  });
  QueryableRelationColumns.remember({
    datasetId: relation.datasetId,
    columns: relation.columns,
    staleAt: relation.staleAt,
    projectionKey: _getRecordedProjectionKey({
      columnReplacements: loadOptions.columnReplacements,
      datasetId: relation.datasetId,
      locationLoadStatus,
    }),
  });
}

async function _loadSingleRelation(
  options: Readonly<{
    loadOptions: Readonly<LoadRelationBytesOptions>;
    relation: AcquiredRelationBytes;
  }>,
): Promise<readonly [Dataset.Id, DuckDbLocationLoadStatus | undefined]> {
  const { loadOptions, relation } = options;
  const coveredJoin = _getCoveredLocationJoin({
    datasetId: relation.datasetId,
    datasetLocations: loadOptions.datasetLocations,
    loadedColumns: relation.columns,
  });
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
  const locationLoadStatus = loadResult?.locationLoadStatus;
  _recordLoadedRelation({
    coveredJoin,
    loadOptions,
    locationLoadStatus,
    relation,
  });
  return [relation.datasetId, locationLoadStatus] as const;
}

/**
 * Writes newly acquired relations to the storage tier and loads every relation
 * into the queryable tier, attaching location joins only when physical bytes
 * cover every ordered address input column.
 *
 * Called by `RelationLoading.loadRelationBytes` during query execution.
 */
export async function loadRelationBytes(
  options: Readonly<LoadRelationBytesOptions>,
): Promise<Record<string, DuckDbLocationLoadStatus>> {
  await writeStoredRelationBytes({ ...options, logger: _relationLogger });
  const statuses = await promiseMap(options.relations, (relation) => {
    return _loadSingleRelation({ loadOptions: options, relation });
  });
  return Object.fromEntries(
    statuses.flatMap(([datasetId, status]) => {
      return status === undefined ? [] : [[datasetId, status] as const];
    }),
  );
}
