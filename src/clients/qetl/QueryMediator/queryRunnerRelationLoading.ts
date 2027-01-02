import { prop } from "@avandar/utils";
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import {
  assertCompleteLocationCatalog,
  assertRequiredLocationJoinsLoaded,
} from "@/clients/qetl/QueryMediator/datasetLocations/assertCompleteLocationSources/assertCompleteLocationSources";
import { LocationProjectionKey } from "@/clients/qetl/QueryMediator/datasetLocations/LocationProjectionKey/LocationProjectionKey";
import { probeRelationCache } from "@/clients/qetl/QueryMediator/getRelationSources";
import { QueryableRelationColumns } from "@/clients/qetl/QueryMediator/QueryableRelationColumns/QueryableRelationColumns";
import { QueryAttempt } from "@/clients/qetl/QueryMediator/QueryAttempt/QueryAttempt";
import {
  buildLeasedScopeGuard,
  getNeededParquetColumnsForQuery,
  readQueryCatalog,
} from "@/clients/qetl/QueryMediator/queryRunnerCatalog";
import {
  acquireRelations,
  getGuardedRelationSources,
  reportRelationsInHand,
} from "@/clients/qetl/QueryMediator/queryRunnerRelationAcquisition";
import { runWithLeasedScopeGuard } from "@/clients/qetl/QueryMediator/queryScopeGuards";
import { createCurrentLocationSourceReader } from "@/clients/qetl/QueryMediator/relationLoading/createCurrentLocationSourceReader";
import { isVirtualDefinitionKind } from "@/clients/qetl/QueryMediator/relationLoading/getVirtualRelationDefinitions/getVirtualRelationDefinitions";
import { RelationLoading } from "@/clients/qetl/QueryMediator/relationLoading/RelationLoading";
import { collectLoadedLocationSources } from "@/clients/qetl/QueryMediator/relationLoading/virtualLocationSources";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetLocationSnapshotProofs } from "@/clients/qetl/QueryMediator/datasetLocations/loadDatasetLocations/loadDatasetLocations";
import type {
  AcquiredRelationBytes,
  DatasetColumnSource,
  NeededColumnsByDatasetId,
  QetlRunnerOptions,
  QetlRunQuery,
  RelationSource,
  RunLeasedQueryOptions,
} from "@/clients/qetl/QueryMediator/QueryMediator.types";
import type {
  DependencyScopeGuard,
  QueryCatalog,
} from "@/clients/qetl/QueryMediator/queryRunnerCatalog";
import type { GuardedRelationSources } from "@/clients/qetl/QueryMediator/queryRunnerRelationAcquisition";
import type {
  QueryLocationSources,
  VirtualHitCheck,
} from "@/clients/qetl/QueryMediator/relationLoading/virtualLocationSources";

type LoadMissingRelationsOptions = GuardedRelationSources & {
  attempt: QueryAttempt;
  catalog: QueryCatalog;
  datasetColumnSource: DatasetColumnSource;
  datasetIds: readonly Dataset.Id[];
  neededByDatasetId: NeededColumnsByDatasetId;
  queryOptions: RunLeasedQueryOptions;
  runQuery: QetlRunQuery;
  runnerOptions: QetlRunnerOptions;
  scopeGuard: DependencyScopeGuard;
  virtualHitCheck: VirtualHitCheck | undefined;
};

function _isVirtual(relation: AcquiredRelationBytes): boolean {
  return isVirtualDefinitionKind(relation.definition?.kind);
}

/**
 * The virtual relations whose new rows may be kept for later queries. Rows read
 * from a source that could not be verified serve only the running query, except
 * in a session that loads every relation as stored.
 */
function _getStorableVirtualRelations(
  options: Readonly<{
    datasetColumnSource: DatasetColumnSource;
    relations: readonly AcquiredRelationBytes[];
  }>,
): AcquiredRelationBytes[] {
  return options.relations.filter((relation) => {
    return (
      _isVirtual(relation) &&
      (options.datasetColumnSource === "stored" ||
        relation.locationSources !== undefined)
    );
  });
}

/**
 * Acquires and loads what neither tier served. New virtual rows are left
 * pending on the attempt, so only a query that succeeds stores them.
 */
async function _loadMissingRelations(
  options: Readonly<LoadMissingRelationsOptions>,
): Promise<void> {
  const { cachedRelations, fetchedRelationBytes } =
    await runWithLeasedScopeGuard({
      ...options.scopeGuard,
      snapshotProofsByDatasetId:
        options.catalog.locations.snapshotProofsByDatasetId,
      operation: () => {
        return acquireRelations({
          ...options,
          definitionByDatasetId: options.catalog.definitionByDatasetId,
        });
      },
    });
  const relations = cachedRelations.concat(fetchedRelationBytes);
  relations.filter(_isVirtual).forEach(({ datasetId }) => {
    options.attempt.provisionalDatasetIds.add(datasetId);
  });
  // Pending before the load: one that fails must still leave these rows here,
  // so the views that did load are dropped.
  options.attempt.pendingWrites.push(
    ..._getStorableVirtualRelations({
      datasetColumnSource: options.datasetColumnSource,
      relations: fetchedRelationBytes,
    }),
  );
  const locationStatuses = await RelationLoading.loadRelationBytes({
    columnReplacements: options.catalog.columnReplacements,
    datasetDuckDbLease: options.queryOptions.datasetDuckDbLease,
    datasetLocations:
      options.datasetColumnSource === "stored"
        ? undefined
        : options.catalog.locations,
    locationReadScopeTicketsByDatasetId: options.catalog.ticketsByDatasetId,
    relations,
    workspaceAuthorization: options.runnerOptions.workspaceAuthorization,
  });
  if (options.queryOptions.requireCompleteLocationSources) {
    assertRequiredLocationJoinsLoaded(locationStatuses);
  }
}

type ProbeMissingRelationsOptions = {
  attempt: QueryAttempt;
  catalog: QueryCatalog;
  datasetColumnSource: DatasetColumnSource;
  guardedVirtualSources: readonly RelationSource[];
  neededByDatasetId: NeededColumnsByDatasetId;
  queryOptions: RunLeasedQueryOptions;
  runnerOptions: QetlRunnerOptions;
  scopeGuard: DependencyScopeGuard;
  virtualHitCheck: VirtualHitCheck | undefined;
};

/** The projection each dataset's loaded view must have been built with. */
function _getProbeProjectionKeys(
  options: Readonly<ProbeMissingRelationsOptions>,
): Record<string, string> | undefined {
  const { catalog, queryOptions, runnerOptions } = options;
  return options.datasetColumnSource === "stored"
    ? undefined
    : LocationProjectionKey.fromCatalogForProbe({
        columnReplacements: catalog.columnReplacements,
        datasetIds: queryOptions.queryDependencies,
        locations: catalog.locations,
        ticketsByDatasetId: catalog.ticketsByDatasetId,
        workspaceEpoch: runnerOptions.workspaceAuthorization?.workspaceEpoch,
        getLoadedColumns: QueryableRelationColumns.getColumns,
        getWorkspaceEpoch: LocationReadScope.getWorkspaceEpoch,
      });
}

/**
 * Finds the datasets DuckDB cannot serve, and notes on the attempt what the
 * query reads from the ones it can.
 */
async function _probeMissingRelations(
  options: Readonly<ProbeMissingRelationsOptions>,
): Promise<Dataset.Id[]> {
  const { catalog, neededByDatasetId, queryOptions, scopeGuard } = options;
  const probeKeys = _getProbeProjectionKeys(options);
  const guardedIds = new Set(
    options.guardedVirtualSources.map(prop("dataset.id")),
  );
  const probedMissingIds = await runWithLeasedScopeGuard({
    ...scopeGuard,
    snapshotProofsByDatasetId: catalog.locations.snapshotProofsByDatasetId,
    operation: () => {
      return probeRelationCache(
        queryOptions.queryDependencies.filter((datasetId) => {
          return !guardedIds.has(datasetId);
        }),
        neededByDatasetId,
        probeKeys,
        options.virtualHitCheck,
      );
    },
  });
  // A guarded virtual dataset runs its nested SQL even when its view is warm.
  const notInQueryableTier = [...guardedIds, ...probedMissingIds];
  reportRelationsInHand({
    datasetIds: queryOptions.queryDependencies,
    exceptIds: notInQueryableTier,
    onRelationFetched: queryOptions.onRelationFetched,
  });
  QueryAttempt.recordServedColumns({
    attempt: options.attempt,
    datasetIds: queryOptions.queryDependencies.filter((datasetId) => {
      return !notInQueryableTier.includes(datasetId);
    }),
    neededByDatasetId,
  });
  return notInQueryableTier;
}

/**
 * Reads the catalog for one query, rejects incomplete location sources when
 * the query requires them, and maps the needed columns to Parquet headers.
 */
async function _prepareQueryCatalog(
  options: Readonly<{
    queryOptions: RunLeasedQueryOptions;
    runnerOptions: QetlRunnerOptions;
  }>,
) {
  const { queryOptions, runnerOptions } = options;
  const datasetColumnSource = runnerOptions.datasetColumnSource ?? "catalog";
  const scopeGuard = buildLeasedScopeGuard({
    datasetColumnSource,
    queryOptions,
    runnerOptions,
  });
  const catalog = await readQueryCatalog({
    datasetColumnSource,
    queryDependencies: queryOptions.queryDependencies,
    scopeGuard,
  });
  if (
    queryOptions.requireCompleteLocationSources &&
    datasetColumnSource !== "stored"
  ) {
    assertCompleteLocationCatalog({
      datasetIds: queryOptions.queryDependencies,
      locations: catalog.locations,
    });
  }
  const neededByDatasetId = getNeededParquetColumnsForQuery({
    catalog,
    datasetColumnSource,
    queryOptions,
  });
  return { catalog, datasetColumnSource, neededByDatasetId, scopeGuard };
}

/**
 * How this query's cache probes check virtual datasets, or `undefined` for a
 * session that loads relations as stored and so joins no locations.
 */
function _makeVirtualHitCheck(
  options: Readonly<{
    attempt: QueryAttempt;
    catalog: QueryCatalog;
    datasetColumnSource: DatasetColumnSource;
    runnerOptions: QetlRunnerOptions;
  }>,
): VirtualHitCheck | undefined {
  return options.datasetColumnSource === "stored"
    ? undefined
    : {
        readCurrent: createCurrentLocationSourceReader({
          attempt: options.attempt,
          locations: options.catalog.locations,
          runnerOptions: options.runnerOptions,
        }),
        virtualDatasetIds: new Set(
          Object.keys(options.catalog.definitionByDatasetId),
        ),
      };
}

/**
 * Notes on the attempt what the query's loaded datasets were read from, and
 * returns what the load read.
 */
function _recordLoadedSources(
  options: Readonly<{
    attempt: QueryAttempt;
    catalog: QueryCatalog;
    datasetIds: readonly Dataset.Id[];
  }>,
): LoadedQueryRelations {
  const { attempt, catalog, datasetIds } = options;
  const locationSources = collectLoadedLocationSources({
    datasetIds,
    locations: catalog.locations,
    virtualDatasetIds: new Set(Object.keys(catalog.definitionByDatasetId)),
  });
  QueryAttempt.recordSources({ attempt, sources: locationSources.sources });
  return {
    locationSources,
    snapshotProofsByDatasetId:
      catalog.locations.snapshotProofsByDatasetId ?? {},
  };
}

/** Resolves guarded sources while the query's scope is leased. */
async function _readGuardedSources(
  options: Readonly<{
    catalog: QueryCatalog;
    queryOptions: RunLeasedQueryOptions;
    scopeGuard: DependencyScopeGuard;
  }>,
): Promise<GuardedRelationSources> {
  const { catalog, queryOptions, scopeGuard } = options;
  return await runWithLeasedScopeGuard({
    ...scopeGuard,
    snapshotProofsByDatasetId: catalog.locations.snapshotProofsByDatasetId,
    operation: () => {
      return getGuardedRelationSources(queryOptions);
    },
  });
}

/** What a query read to load its relations, and the sources behind them. */
type LoadedQueryRelations = Readonly<{
  locationSources: QueryLocationSources;
  snapshotProofsByDatasetId: Readonly<
    Record<string, DatasetLocationSnapshotProofs>
  >;
}>;

/**
 * Loads each query dataset into DuckDB from the queryable tier, the storage
 * tier, or a source acquire, reading catalog and location metadata first so
 * physical column coverage and view projections share one validated snapshot.
 * New raw bytes are stored as they arrive. New virtual rows, loaded virtual
 * views and the sources read are recorded on `attempt` until it commits.
 */
export async function loadQueryRelations(
  options: Readonly<{
    attempt: QueryAttempt;
    queryOptions: RunLeasedQueryOptions;
    runQuery: QetlRunQuery;
    runnerOptions: QetlRunnerOptions;
  }>,
): Promise<LoadedQueryRelations> {
  const { attempt, queryOptions, runnerOptions } = options;
  const prepared = await _prepareQueryCatalog({ queryOptions, runnerOptions });
  const { catalog } = prepared;
  const scopeGuard = {
    ...prepared.scopeGuard,
    nestedReads: attempt.nestedReads,
  };
  const guardedSources = await _readGuardedSources({
    catalog,
    queryOptions,
    scopeGuard,
  });
  const loadOptions = {
    ...options,
    ...prepared,
    ...guardedSources,
    scopeGuard,
    virtualHitCheck: _makeVirtualHitCheck({
      ...prepared,
      attempt,
      runnerOptions,
    }),
  };
  const notInQueryableTier = await _probeMissingRelations(loadOptions);
  await _loadMissingRelations({
    ...loadOptions,
    datasetIds: notInQueryableTier,
  });
  return _recordLoadedSources({
    attempt,
    catalog,
    datasetIds: queryOptions.queryDependencies,
  });
}
