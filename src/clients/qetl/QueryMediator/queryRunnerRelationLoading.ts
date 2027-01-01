import { makeIdLookupMap, prop, propEq } from "@avandar/utils";
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import {
  assertCompleteLocationCatalog,
  assertRequiredLocationJoinsLoaded,
} from "@/clients/qetl/QueryMediator/datasetLocations/assertCompleteLocationSources/assertCompleteLocationSources";
import { LocationProjectionKey } from "@/clients/qetl/QueryMediator/datasetLocations/LocationProjectionKey/LocationProjectionKey";
import {
  getRelationSources,
  probeRelationCache,
} from "@/clients/qetl/QueryMediator/getRelationSources";
import { notifyRelationFetched } from "@/clients/qetl/QueryMediator/notifyRelationFetched/notifyRelationFetched";
import { QueryableRelationColumns } from "@/clients/qetl/QueryMediator/QueryableRelationColumns/QueryableRelationColumns";
import {
  buildLeasedScopeGuard,
  getNeededParquetColumnsForQuery,
  readQueryCatalog,
} from "@/clients/qetl/QueryMediator/queryRunnerCatalog";
import { runWithLeasedScopeGuard } from "@/clients/qetl/QueryMediator/queryScopeGuards";
import { RelationLoading } from "@/clients/qetl/QueryMediator/relationLoading/RelationLoading";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { LogicalDefinition } from "$/models/relations/RelationCacheKey/RelationCacheKey.types";
import type { DatasetLocationSnapshotProofs } from "@/clients/qetl/QueryMediator/datasetLocations/loadDatasetLocations/loadDatasetLocations";
import type {
  AcquiredRelationBytes,
  DatasetColumnSource,
  NeededColumnsByDatasetId,
  QetlRunnerOptions,
  QetlRunQuery,
  RelationFetchedListener,
  RelationSource,
  RunLeasedQueryOptions,
} from "@/clients/qetl/QueryMediator/QueryMediator.types";
import type {
  DependencyScopeGuard,
  QueryCatalog,
} from "@/clients/qetl/QueryMediator/queryRunnerCatalog";

/** Sources resolved up front for a query that validates its relations. */
type GuardedRelationSources = {
  guardedVirtualSources: readonly RelationSource[];
  prefetchedSourcesByDatasetId: ReadonlyMap<Dataset.Id, RelationSource>;
};

type AcquireRelationsOptions = GuardedRelationSources & {
  datasetIds: readonly Dataset.Id[];
  definitionByDatasetId: Readonly<Record<string, LogicalDefinition>>;
  neededByDatasetId: NeededColumnsByDatasetId;
  queryOptions: RunLeasedQueryOptions;
  runQuery: QetlRunQuery;
  runnerOptions: QetlRunnerOptions;
};

/**
 * Tells the caller each of these datasets is in hand, leaving out
 * `exceptIds`. A query without a callback reports nothing.
 */
function _reportRelationsInHand(
  options: Readonly<{
    datasetIds: readonly Dataset.Id[];
    exceptIds?: readonly Dataset.Id[];
    onRelationFetched: RelationFetchedListener | undefined;
  }>,
): void {
  const { onRelationFetched } = options;
  if (!onRelationFetched) {
    return;
  }
  const exceptIds = new Set<string>(options.exceptIds ?? []);
  options.datasetIds.forEach((datasetId) => {
    if (!exceptIds.has(datasetId)) {
      notifyRelationFetched(onRelationFetched, datasetId);
    }
  });
}

/**
 * Resolves guarded sources once before cached relations can be served. A
 * guarded virtual source is never served from cache: its bytes do not say what
 * it read.
 */
async function _getGuardedRelationSources(
  queryOptions: Readonly<RunLeasedQueryOptions>,
): Promise<GuardedRelationSources> {
  const isGuarded =
    queryOptions.assertQueryRelations !== undefined ||
    queryOptions.requireCompleteLocationSources === true;
  if (!isGuarded || queryOptions.queryDependencies.length === 0) {
    return {
      guardedVirtualSources: [],
      prefetchedSourcesByDatasetId: new Map(),
    };
  }
  const sources = await getRelationSources(queryOptions.queryDependencies);
  const sourceIds = new Set(sources.map(prop("dataset.id")));
  const hasUnavailableSource = queryOptions.queryDependencies.some((id) => {
    return !sourceIds.has(id);
  });
  if (hasUnavailableSource) {
    throw new Error("Cannot validate sources for every query dataset");
  }
  return {
    guardedVirtualSources: sources.filter(propEq("sourceType", "virtual")),
    prefetchedSourcesByDatasetId: makeIdLookupMap(sources, {
      key: "dataset.id",
    }),
  };
}

async function _getUncachedRelationSources({
  uncachedDatasetIds,
  prefetchedSourcesByDatasetId,
}: Readonly<{
  uncachedDatasetIds: readonly Dataset.Id[];
  prefetchedSourcesByDatasetId: ReadonlyMap<Dataset.Id, RelationSource>;
}>): Promise<RelationSource[]> {
  const missingSourceIds = uncachedDatasetIds.filter((id) => {
    return !prefetchedSourcesByDatasetId.has(id);
  });
  const additionalSources =
    missingSourceIds.length > 0
      ? await getRelationSources(missingSourceIds)
      : [];
  const sourcesById = new Map(prefetchedSourcesByDatasetId);
  additionalSources.forEach((source) => {
    sourcesById.set(source.dataset.id, source);
  });
  return uncachedDatasetIds.flatMap((id) => {
    const source = sourcesById.get(id);
    return source ? [source] : [];
  });
}

/**
 * Serves the relations the storage tier holds and acquires the rest from
 * their sources. An empty uncached list skips `getRelationSources`, which
 * does not short-circuit on its own.
 */
async function _acquireRelations(
  options: Readonly<AcquireRelationsOptions>,
): Promise<{
  cachedRelations: AcquiredRelationBytes[];
  fetchedRelationBytes: AcquiredRelationBytes[];
}> {
  const guardedIds = new Set(
    options.guardedVirtualSources.map(prop("dataset.id")),
  );
  const { cachedRelations, growFromColumnsByDatasetId, uncachedDatasetIds } =
    await RelationLoading.probeStorageRelationCache({
      datasetIds: options.datasetIds.filter((id) => {
        return !guardedIds.has(id);
      }),
      definitionByDatasetId: options.definitionByDatasetId,
      neededByDatasetId: options.neededByDatasetId,
      principalKey: options.runnerOptions.principalKey,
      relationCache: options.runnerOptions.relationCache,
    });
  _reportRelationsInHand({
    datasetIds: cachedRelations.map(prop("datasetId")),
    onRelationFetched: options.queryOptions.onRelationFetched,
  });
  const relationSources = await _getUncachedRelationSources({
    uncachedDatasetIds,
    prefetchedSourcesByDatasetId: options.prefetchedSourcesByDatasetId,
  });
  const fetchedRelationBytes = await RelationLoading.fetchRelationBytes({
    datasetDuckDbLease: options.queryOptions.datasetDuckDbLease,
    growFromColumnsByDatasetId,
    neededByDatasetId: options.neededByDatasetId,
    relationSources: relationSources.concat(options.guardedVirtualSources),
    runQuery: options.runQuery,
    onRelationFetched: options.queryOptions.onRelationFetched,
  });
  return { cachedRelations, fetchedRelationBytes };
}

type LoadMissingRelationsOptions = GuardedRelationSources & {
  catalog: QueryCatalog;
  datasetColumnSource: DatasetColumnSource;
  datasetIds: readonly Dataset.Id[];
  neededByDatasetId: NeededColumnsByDatasetId;
  queryOptions: RunLeasedQueryOptions;
  runQuery: QetlRunQuery;
  runnerOptions: QetlRunnerOptions;
  scopeGuard: DependencyScopeGuard;
};

async function _loadMissingRelations(
  options: Readonly<LoadMissingRelationsOptions>,
): Promise<void> {
  const { cachedRelations, fetchedRelationBytes } =
    await runWithLeasedScopeGuard({
      ...options.scopeGuard,
      snapshotProofsByDatasetId:
        options.catalog.locations.snapshotProofsByDatasetId,
      operation: () => {
        return _acquireRelations({
          guardedVirtualSources: options.guardedVirtualSources,
          prefetchedSourcesByDatasetId: options.prefetchedSourcesByDatasetId,
          datasetIds: options.datasetIds,
          definitionByDatasetId: options.catalog.definitionByDatasetId,
          neededByDatasetId: options.neededByDatasetId,
          queryOptions: options.queryOptions,
          runQuery: options.runQuery,
          runnerOptions: options.runnerOptions,
        });
      },
    });
  const locationStatuses = await RelationLoading.loadRelationBytes({
    columnReplacements: options.catalog.columnReplacements,
    datasetDuckDbLease: options.queryOptions.datasetDuckDbLease,
    datasetLocations:
      options.datasetColumnSource === "stored"
        ? undefined
        : options.catalog.locations,
    locationReadScopeTicketsByDatasetId: options.catalog.ticketsByDatasetId,
    principalKey: options.runnerOptions.principalKey,
    relationCache: options.runnerOptions.relationCache,
    relations: cachedRelations.concat(fetchedRelationBytes),
    relationsToStore: fetchedRelationBytes,
    workspaceAuthorization: options.runnerOptions.workspaceAuthorization,
  });
  if (options.queryOptions.requireCompleteLocationSources) {
    assertRequiredLocationJoinsLoaded(locationStatuses);
  }
}

type ProbeMissingRelationsOptions = {
  catalog: QueryCatalog;
  datasetColumnSource: DatasetColumnSource;
  guardedVirtualSources: readonly RelationSource[];
  neededByDatasetId: NeededColumnsByDatasetId;
  queryOptions: RunLeasedQueryOptions;
  runnerOptions: QetlRunnerOptions;
  scopeGuard: DependencyScopeGuard;
};

async function _probeMissingRelations(
  options: Readonly<ProbeMissingRelationsOptions>,
): Promise<Dataset.Id[]> {
  const { catalog, datasetColumnSource, neededByDatasetId } = options;
  const { queryOptions, runnerOptions, scopeGuard } = options;
  const probeKeys =
    datasetColumnSource === "stored"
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
      );
    },
  });
  // Cached virtual bytes carry no resolved concept plan to validate.
  const notInQueryableTier = [...guardedIds, ...probedMissingIds];
  _reportRelationsInHand({
    datasetIds: queryOptions.queryDependencies,
    exceptIds: notInQueryableTier,
    onRelationFetched: queryOptions.onRelationFetched,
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
 * Loads each query dataset into DuckDB from the queryable tier, the storage
 * tier, or a source acquire, reading catalog and location metadata first so
 * physical column coverage and view projections share one validated snapshot.
 */
export async function loadQueryRelations(
  options: Readonly<{
    queryOptions: RunLeasedQueryOptions;
    runQuery: QetlRunQuery;
    runnerOptions: QetlRunnerOptions;
  }>,
): Promise<Readonly<Record<string, DatasetLocationSnapshotProofs>>> {
  const { queryOptions, runnerOptions } = options;
  const { catalog, datasetColumnSource, neededByDatasetId, scopeGuard } =
    await _prepareQueryCatalog({ queryOptions, runnerOptions });
  const guardedSources = await runWithLeasedScopeGuard({
    ...scopeGuard,
    snapshotProofsByDatasetId: catalog.locations.snapshotProofsByDatasetId,
    operation: () => {
      return _getGuardedRelationSources(queryOptions);
    },
  });
  const notInQueryableTier = await _probeMissingRelations({
    catalog,
    datasetColumnSource,
    guardedVirtualSources: guardedSources.guardedVirtualSources,
    neededByDatasetId,
    queryOptions,
    runnerOptions,
    scopeGuard,
  });
  await _loadMissingRelations({
    ...options,
    ...guardedSources,
    catalog,
    datasetColumnSource,
    datasetIds: notInQueryableTier,
    neededByDatasetId,
    scopeGuard,
  });
  return catalog.locations.snapshotProofsByDatasetId ?? {};
}
