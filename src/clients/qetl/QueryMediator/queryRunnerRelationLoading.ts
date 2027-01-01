import {
  makeBucketRecord,
  makeIdLookupMap,
  prop,
  propEq,
} from "@avandar/utils";
import { CatalogReads } from "@/clients/qetl/QueryMediator/CatalogReads/CatalogReads";
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import {
  assertCompleteLocationCatalog,
  assertRequiredLocationJoinsLoaded,
} from "@/clients/qetl/QueryMediator/datasetLocations/assertCompleteLocationSources/assertCompleteLocationSources";
import {
  loadDatasetLocations,
  NO_DATASET_LOCATIONS,
} from "@/clients/qetl/QueryMediator/datasetLocations/loadDatasetLocations/loadDatasetLocations";
import { LocationProjectionKey } from "@/clients/qetl/QueryMediator/datasetLocations/LocationProjectionKey/LocationProjectionKey";
import { getNeededColumnsFromQuery } from "@/clients/qetl/QueryMediator/getNeededColumnsFromQuery/getNeededColumnsFromQuery";
import { getParquetColumnNamesFromNeeded } from "@/clients/qetl/QueryMediator/getParquetColumnNamesFromNeeded/getParquetColumnNamesFromNeeded";
import {
  getRelationSources,
  probeRelationCache,
} from "@/clients/qetl/QueryMediator/getRelationSources";
import { notifyRelationFetched } from "@/clients/qetl/QueryMediator/notifyRelationFetched/notifyRelationFetched";
import { QueryableRelationColumns } from "@/clients/qetl/QueryMediator/QueryableRelationColumns/QueryableRelationColumns";
import { runWithLeasedScopeGuard } from "@/clients/qetl/QueryMediator/queryScopeGuards";
import { getVirtualRelationDefinitions } from "@/clients/qetl/QueryMediator/relationLoading/getVirtualRelationDefinitions/getVirtualRelationDefinitions";
import { RelationLoading } from "@/clients/qetl/QueryMediator/relationLoading/RelationLoading";
import { loadColumnReplacements } from "@/lib/dataDictionaries/loadColumnReplacements/loadColumnReplacements";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { LogicalDefinition } from "$/models/relations/RelationCacheKey/RelationCacheKey.types";
import type { LocationReadScopeTicket } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import type {
  DatasetLocationsCatalog,
  DatasetLocationSnapshotProofs,
} from "@/clients/qetl/QueryMediator/datasetLocations/loadDatasetLocations/loadDatasetLocations";
import type {
  AcquiredRelationBytes,
  DatasetColumnSource,
  LoadedColumnReplacements,
  NeededColumnsByDatasetId,
  QetlRunnerOptions,
  QetlRunQuery,
  RelationFetchedListener,
  RelationSource,
  RunLeasedQueryOptions,
} from "@/clients/qetl/QueryMediator/QueryMediator.types";
import type { RetireObsoleteDatasetsOptions } from "@/clients/qetl/QueryMediator/queryScopeGuards";

/** What a query reads from the dataset catalog before it loads relations. */
type QueryCatalog = Readonly<{
  columns: readonly DatasetColumn.T[] | undefined;
  /** Undefined for a `stored` session and for a query that names no dataset. */
  columnReplacements: LoadedColumnReplacements | undefined;
  /** Each virtual dataset's definition, its storage entries' key. */
  definitionByDatasetId: Readonly<Record<string, LogicalDefinition>>;
  locations: DatasetLocationsCatalog;
  ticketsByDatasetId: Readonly<Record<string, LocationReadScopeTicket>>;
}>;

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

type DependencyScopeGuard = RetireObsoleteDatasetsOptions &
  Readonly<{
    ticketsByDatasetId: Readonly<Record<string, LocationReadScopeTicket>>;
  }>;

const EMPTY_QUERY_CATALOG: QueryCatalog = Object.freeze({
  columns: undefined,
  columnReplacements: undefined,
  definitionByDatasetId: Object.freeze({}),
  locations: NO_DATASET_LOCATIONS,
  ticketsByDatasetId: Object.freeze({}),
});

function _buildLeasedScopeGuard(
  options: Readonly<{
    datasetColumnSource: DatasetColumnSource;
    queryOptions: RunLeasedQueryOptions;
    runnerOptions: QetlRunnerOptions;
  }>,
): DependencyScopeGuard {
  const { datasetColumnSource, queryOptions, runnerOptions } = options;
  const rawTickets = queryOptions.locationReadScopeTicketsByDatasetId;
  const ticketsByDatasetId =
    datasetColumnSource === "stored" ||
    queryOptions.queryDependencies.length === 0 ||
    rawTickets === undefined
      ? {}
      : Object.fromEntries(
          queryOptions.queryDependencies.flatMap((datasetId) => {
            const ticket = rawTickets[datasetId];
            return ticket === undefined ? [] : [[datasetId, ticket] as const];
          }),
        );
  return {
    workspaceAuthorization: runnerOptions.workspaceAuthorization,
    ticketsByDatasetId,
    datasetIds: queryOptions.queryDependencies,
    datasetDuckDbLease: queryOptions.datasetDuckDbLease,
  };
}

/**
 * Reads dataset columns once, resolves authorized location settings and found
 * rows, computes column replacements over stored columns, and preserves virtual
 * definitions. Skips all catalog and location work for `stored` sessions and
 * queries with zero dependencies.
 */
async function _readQueryCatalog(
  options: Readonly<{
    datasetColumnSource: DatasetColumnSource;
    queryDependencies: readonly Dataset.Id[];
    scopeGuard: DependencyScopeGuard;
  }>,
): Promise<QueryCatalog> {
  return await runWithLeasedScopeGuard({
    ...options.scopeGuard,
    operation: async () => {
      if (
        options.datasetColumnSource === "stored" ||
        options.queryDependencies.length === 0
      ) {
        return EMPTY_QUERY_CATALOG;
      }
      const [columns, definitionByDatasetId] = await Promise.all([
        CatalogReads.readDatasetColumns(options.queryDependencies),
        getVirtualRelationDefinitions(options.queryDependencies),
      ]);
      const locations = await loadDatasetLocations({
        tickets: options.scopeGuard.ticketsByDatasetId,
        columns,
      });
      const columnReplacements = await loadColumnReplacements(
        options.queryDependencies,
        { columns, locations },
      );
      return {
        columns,
        columnReplacements,
        definitionByDatasetId,
        locations,
        ticketsByDatasetId: options.scopeGuard.ticketsByDatasetId,
      };
    },
  });
}

/**
 * Maps query-facing needed column names to physical Parquet headers using the
 * already-read catalog and location definitions, without re-reading columns.
 */
function _getNeededParquetColumnsForQuery(
  options: Readonly<{
    catalog: QueryCatalog;
    datasetColumnSource: DatasetColumnSource;
    queryOptions: RunLeasedQueryOptions;
  }>,
): NeededColumnsByDatasetId {
  const { catalog, datasetColumnSource, queryOptions } = options;
  if (queryOptions.queryDependencies.length === 0) {
    return {};
  }
  const inferred = getNeededColumnsFromQuery({
    conceptRelations: queryOptions.conceptRelations,
    datasetIds: queryOptions.queryDependencies,
    rawSql: queryOptions.rawSql,
  });
  const requestedByDatasetId: NeededColumnsByDatasetId = {
    ...inferred,
    ...queryOptions.neededColumnsByDatasetId,
  };
  if (datasetColumnSource === "stored") {
    return requestedByDatasetId;
  }
  const columnsByDatasetId = makeBucketRecord(catalog.columns ?? [], {
    key: "datasetId",
  });
  return Object.fromEntries(
    queryOptions.queryDependencies.map((datasetId) => {
      return [
        datasetId,
        getParquetColumnNamesFromNeeded({
          datasetColumns: columnsByDatasetId[datasetId] ?? [],
          needed: requestedByDatasetId[datasetId] ?? "all",
          locationColumns:
            catalog.locations.locationColumnsByDatasetId[datasetId],
          locationBinding: catalog.locations.bindingByDatasetId[datasetId],
          locationState: catalog.locations.stateByDatasetId[datasetId],
        }),
      ];
    }),
  );
}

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
  if (
    !isGuarded ||
    queryOptions.queryDependencies.length === 0
  ) {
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
  const datasetColumnSource = runnerOptions.datasetColumnSource ?? "catalog";
  const scopeGuard = _buildLeasedScopeGuard({
    datasetColumnSource,
    queryOptions,
    runnerOptions,
  });
  const catalog = await _readQueryCatalog({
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
  const neededByDatasetId = _getNeededParquetColumnsForQuery({
    catalog,
    datasetColumnSource,
    queryOptions,
  });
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
