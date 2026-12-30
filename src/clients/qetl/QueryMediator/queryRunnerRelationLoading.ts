import { makeBucketRecord, prop, where } from "@avandar/utils";
import { DatasetColumnClient } from "@/clients/datasets/DatasetColumnClient";
import { getNeededColumnsFromQuery } from "@/clients/qetl/QueryMediator/getNeededColumnsFromQuery/getNeededColumnsFromQuery";
import { getParquetColumnNamesFromNeeded } from "@/clients/qetl/QueryMediator/getParquetColumnNamesFromNeeded/getParquetColumnNamesFromNeeded";
import {
  getRelationSources,
  probeRelationCache,
} from "@/clients/qetl/QueryMediator/getRelationSources";
import { notifyRelationFetched } from "@/clients/qetl/QueryMediator/notifyRelationFetched/notifyRelationFetched";
import { alignVirtualSourcesWithDefinitions } from "@/clients/qetl/QueryMediator/relationLoading/alignVirtualSourcesWithDefinitions/alignVirtualSourcesWithDefinitions";
import { getVirtualRelationDefinitions } from "@/clients/qetl/QueryMediator/relationLoading/getVirtualRelationDefinitions/getVirtualRelationDefinitions";
import { RelationLoading } from "@/clients/qetl/QueryMediator/relationLoading/RelationLoading";
import { AvaQueryClient } from "@/config/AvaQueryClient";
import { loadColumnReplacements } from "@/lib/dataDictionaries/loadColumnReplacements/loadColumnReplacements";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { LogicalDefinition } from "$/models/relations/RelationCacheKey/RelationCacheKey.types";
import type {
  AcquiredRelationBytes,
  DatasetColumnSource,
  LoadedColumnReplacements,
  NeededColumnsByDatasetId,
  QetlRunnerOptions,
  QetlRunQuery,
  RelationFetchedListener,
  RunLeasedQueryOptions,
} from "@/clients/qetl/QueryMediator/QueryMediator.types";

/** What a query reads from the dataset catalog before it loads relations. */
type QueryCatalog = {
  /** Undefined for a `stored` session and for a query that names no dataset. */
  columnReplacements: LoadedColumnReplacements | undefined;
  /**
   * Each virtual dataset's definition: its storage entries' key, and what its
   * loaded table must have been built from.
   */
  definitionByDatasetId: Readonly<Record<string, LogicalDefinition>>;
};

function _hasFiniteColumnSet({
  neededByDatasetId,
  datasetIds,
}: {
  neededByDatasetId: NeededColumnsByDatasetId;
  datasetIds: readonly Dataset.Id[];
}): boolean {
  return datasetIds.some((datasetId) => {
    return (neededByDatasetId[datasetId] ?? "all") !== "all";
  });
}

/**
 * Maps query-facing names to Parquet headers. Skips the column catalog when
 * every dataset already needs `"all"` or when the session's relations are
 * `stored`.
 */
async function _getParquetNeededByDatasetId(
  options: Readonly<{
    datasetColumnSource: DatasetColumnSource;
    datasetIds: readonly Dataset.Id[];
    neededByDatasetId: NeededColumnsByDatasetId;
  }>,
): Promise<NeededColumnsByDatasetId> {
  if (
    options.datasetColumnSource === "stored" ||
    !_hasFiniteColumnSet({
      neededByDatasetId: options.neededByDatasetId,
      datasetIds: options.datasetIds,
    })
  ) {
    return options.neededByDatasetId;
  }
  const columns = await DatasetColumnClient.withCache(AvaQueryClient)
    .withEnsureQueryData()
    .getAll(where("dataset_id", "in", options.datasetIds));
  const columnsByDatasetId = makeBucketRecord(columns, { key: "datasetId" });
  return Object.fromEntries(
    options.datasetIds.map((datasetId) => {
      return [
        datasetId,
        getParquetColumnNamesFromNeeded({
          datasetColumns: columnsByDatasetId[datasetId] ?? [],
          needed: options.neededByDatasetId[datasetId] ?? "all",
        }),
      ];
    }),
  );
}

async function _getNeededParquetColumnsForQuery(
  options: Readonly<{
    datasetColumnSource: DatasetColumnSource;
    queryOptions: RunLeasedQueryOptions;
  }>,
): Promise<NeededColumnsByDatasetId> {
  const { queryOptions } = options;
  const inferred = getNeededColumnsFromQuery({
    conceptRelations: queryOptions.conceptRelations,
    datasetIds: queryOptions.queryDependencies,
    rawSql: queryOptions.rawSql,
  });
  return _getParquetNeededByDatasetId({
    datasetColumnSource: options.datasetColumnSource,
    datasetIds: queryOptions.queryDependencies,
    neededByDatasetId: {
      ...inferred,
      ...queryOptions.neededColumnsByDatasetId,
    },
  });
}

/**
 * Reads each dataset's renames, casts, and conversions, with the projection
 * key its loaded view is checked against, and each virtual dataset's
 * definition.
 */
async function _readQueryCatalog(
  options: Readonly<{
    datasetColumnSource: DatasetColumnSource;
    queryDependencies: readonly Dataset.Id[];
  }>,
): Promise<QueryCatalog> {
  if (
    options.datasetColumnSource === "stored" ||
    options.queryDependencies.length === 0
  ) {
    return { columnReplacements: undefined, definitionByDatasetId: {} };
  }
  const [columnReplacements, definitionByDatasetId] = await Promise.all([
    loadColumnReplacements(options.queryDependencies),
    getVirtualRelationDefinitions(options.queryDependencies),
  ]);
  return { columnReplacements, definitionByDatasetId };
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

type AcquireRelationsOptions = {
  /** The virtual datasets already being acquired around this query. */
  acquiringDatasetIds: readonly Dataset.Id[];
  datasetIds: readonly Dataset.Id[];
  definitionByDatasetId: Readonly<Record<string, LogicalDefinition>>;
  neededByDatasetId: NeededColumnsByDatasetId;
  queryOptions: RunLeasedQueryOptions;
  runQuery: QetlRunQuery;
  runnerOptions: QetlRunnerOptions;
};

/**
 * Refuses to acquire a dataset an outer level of the same query is already
 * acquiring. Its SQL reads itself, directly or through other virtual
 * datasets, so each nested query would miss on it again and never end.
 */
function _assertNoCyclicAcquisition(
  options: Readonly<{
    acquiringDatasetIds: readonly Dataset.Id[];
    uncachedDatasetIds: readonly Dataset.Id[];
  }>,
): void {
  const cyclicDatasetId = options.uncachedDatasetIds.find((datasetId) => {
    return options.acquiringDatasetIds.includes(datasetId);
  });
  if (cyclicDatasetId !== undefined) {
    // `QueryErrorKind` recognizes this message by its opening words.
    throw new Error(
      `Cyclic virtual dataset definition: dataset '${cyclicDatasetId}' cannot be loaded while it is already being loaded`,
    );
  }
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
  const { cachedRelations, growFromColumnsByDatasetId, uncachedDatasetIds } =
    await RelationLoading.probeStorageRelationCache({
      datasetIds: options.datasetIds,
      definitionByDatasetId: options.definitionByDatasetId,
      neededByDatasetId: options.neededByDatasetId,
      principalKey: options.runnerOptions.principalKey,
      relationCache: options.runnerOptions.relationCache,
    });
  // Checked after the storage probe: a dataset either tier can serve ends the
  // chain, so only one that would have to be acquired again is a cycle.
  _assertNoCyclicAcquisition({
    acquiringDatasetIds: options.acquiringDatasetIds,
    uncachedDatasetIds,
  });
  _reportRelationsInHand({
    datasetIds: cachedRelations.map(prop("datasetId")),
    onRelationFetched: options.queryOptions.onRelationFetched,
  });
  // A virtual source runs its definition's SQL, the SQL both probes compared
  // against, even when its own cached record still holds other SQL.
  const relationSources = alignVirtualSourcesWithDefinitions({
    relationSources:
      uncachedDatasetIds.length > 0
        ? await getRelationSources(uncachedDatasetIds)
        : [],
    definitionByDatasetId: options.definitionByDatasetId,
  });
  const fetchedRelationBytes = await RelationLoading.fetchRelationBytes({
    acquiringDatasetIds: options.acquiringDatasetIds,
    datasetDuckDbLease: options.queryOptions.datasetDuckDbLease,
    growFromColumnsByDatasetId,
    neededByDatasetId: options.neededByDatasetId,
    relationSources,
    runQuery: options.runQuery,
    onRelationFetched: options.queryOptions.onRelationFetched,
  });
  return { cachedRelations, fetchedRelationBytes };
}

/**
 * Loads each query dataset into DuckDB from the queryable tier, the storage
 * tier, or a source acquire, using the columns the query needs. A dataset
 * already in DuckDB is reloaded when its view was built with another
 * projection than the catalog now gives it, or, for a virtual dataset, from
 * SQL other than its current definition.
 */
export async function loadQueryRelations(
  options: Readonly<{
    queryOptions: RunLeasedQueryOptions;
    runQuery: QetlRunQuery;
    runnerOptions: QetlRunnerOptions;
  }>,
): Promise<void> {
  const { queryOptions, runnerOptions } = options;
  const datasetColumnSource = runnerOptions.datasetColumnSource ?? "catalog";
  const neededByDatasetId = await _getNeededParquetColumnsForQuery({
    datasetColumnSource,
    queryOptions,
  });
  const catalog = await _readQueryCatalog({
    datasetColumnSource,
    queryDependencies: queryOptions.queryDependencies,
  });
  const notInQueryableTier = await probeRelationCache(
    queryOptions.queryDependencies,
    neededByDatasetId,
    catalog.columnReplacements?.projectionKeyByDatasetId,
    catalog.definitionByDatasetId,
  );
  _reportRelationsInHand({
    datasetIds: queryOptions.queryDependencies,
    exceptIds: notInQueryableTier,
    onRelationFetched: queryOptions.onRelationFetched,
  });
  const { cachedRelations, fetchedRelationBytes } = await _acquireRelations({
    ...options,
    acquiringDatasetIds: queryOptions.acquiringDatasetIds ?? [],
    datasetIds: notInQueryableTier,
    definitionByDatasetId: catalog.definitionByDatasetId,
    neededByDatasetId,
  });
  await RelationLoading.loadRelationBytes({
    columnReplacements: catalog.columnReplacements,
    datasetDuckDbLease: queryOptions.datasetDuckDbLease,
    principalKey: runnerOptions.principalKey,
    relationCache: runnerOptions.relationCache,
    relations: cachedRelations.concat(fetchedRelationBytes),
    relationsToStore: fetchedRelationBytes,
  });
}
