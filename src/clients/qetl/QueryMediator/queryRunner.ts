import { makeBucketRecord, prop, where } from "@avandar/utils";
import { DatasetColumnClient } from "@/clients/datasets/DatasetColumnClient";
import { DatasetDuckDbCoordinator } from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";
import { DuckDbClient } from "@/clients/DuckDbClient/DuckDbClient";
import { loadConceptRelations } from "@/clients/qetl/QueryMediator/conceptRelation/loadConceptRelations";
import { getConceptSpineTableNameFromRef } from "@/clients/qetl/QueryMediator/conceptRelation/loadConceptSpine/loadConceptSpine";
import { expandRelationRefs } from "@/clients/qetl/QueryMediator/expandRelationRefs/expandRelationRefs";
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
import type { QueryResult } from "$/models/queries/QueryResult/QueryResult";
import type { LogicalDefinition } from "$/models/relations/RelationCacheKey/RelationCacheKey.types";
import type { DatasetDuckDbLease } from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";
import type { UnknownRow } from "@/clients/DuckDbClient/DuckDbClient";
import type { ConceptRelationPlan } from "@/clients/qetl/QueryMediator/conceptRelation/conceptRelation.types";
import type {
  AcquiredRelationBytes,
  DatasetColumnSource,
  LoadedColumnReplacements,
  NeededColumnsByDatasetId,
  QetlRunnerOptions,
  QetlRunQuery,
  RelationFetchedListener,
  RunLeasedQueryOptions,
  RunQetlQueryOptions,
} from "@/clients/qetl/QueryMediator/QueryMediator.types";
import type { UnknownObject } from "@avandar/utils";

function _hasFiniteColumnSet(
  neededByDatasetId: NeededColumnsByDatasetId,
  datasetIds: readonly Dataset.Id[],
): boolean {
  return datasetIds.some((datasetId) => {
    return (neededByDatasetId[datasetId] ?? "all") !== "all";
  });
}

/**
 * Maps query-facing names to Parquet headers. Skips the column catalog when
 * every dataset already needs `"all"`, so an `"all"` cache hit still costs
 * no extra dataset-column read, and when the session's relations are
 * `stored`, whose Parquet headers already are the query-facing names.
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
    !_hasFiniteColumnSet(options.neededByDatasetId, options.datasetIds)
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
    // A caller-stated set replaces inference for the datasets it names, and
    // only those. Inference reads a select list, which a `CREATE TABLE AS
    // SELECT` does not expose, so without an override that shape always
    // acquires `"all"`.
    neededByDatasetId: {
      ...inferred,
      ...queryOptions.neededColumnsByDatasetId,
    },
  });
}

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

/**
 * Reads each dataset's renames, casts, and conversions, with the projection
 * key its loaded view is checked against, and each virtual dataset's
 * definition. A `stored` session reads nothing: its Parquet already holds
 * the query-facing columns, and its visitor may hold no grant on the
 * catalog. A query that names no dataset reads nothing either. Every other
 * query reads it, mostly from the query cache, because a view already in
 * DuckDB is only current if its projection, and a virtual dataset's
 * definition, still is.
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

/**
 * Serves the relations the storage tier holds and acquires the rest from
 * their sources. An empty uncached list skips `getRelationSources`, which
 * does not short-circuit on its own.
 */
async function _acquireRelations(
  options: Readonly<{
    datasetIds: readonly Dataset.Id[];
    definitionByDatasetId: Readonly<Record<string, LogicalDefinition>>;
    neededByDatasetId: NeededColumnsByDatasetId;
    queryOptions: RunLeasedQueryOptions;
    runQuery: QetlRunQuery;
    runnerOptions: QetlRunnerOptions;
  }>,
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
 * projection than the catalog now gives it, for example after a code list
 * it converts with was relabeled, or, for a virtual dataset, from SQL other
 * than its current definition.
 */
async function _loadQueryRelations(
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

async function _runLeasedQuery<RowObject extends UnknownObject>(
  options: Readonly<{
    runnerOptions: QetlRunnerOptions;
    queryOptions: RunLeasedQueryOptions;
    runQuery: QetlRunQuery;
  }>,
): Promise<Blob | QueryResult.T<RowObject>> {
  const { runnerOptions, queryOptions } = options;
  await runnerOptions.prepareDuckDbDatasets?.({
    datasetIds: queryOptions.queryDependencies,
    datasetDuckDbLease: queryOptions.datasetDuckDbLease,
  });
  await _loadQueryRelations(options);
  // Strictly after the datasets: a concept's view reads their `ava_rows_`
  // views, and DuckDB binds a view's sources when it is defined.
  await loadConceptRelations({
    conceptRelations: queryOptions.conceptRelations,
    datasetDuckDbLease: queryOptions.datasetDuckDbLease,
  });
  const duckDbQueryOptions = {
    datasetDuckDbLease: queryOptions.datasetDuckDbLease,
    datasetTableReadMode: runnerOptions.duckDbReadMode,
    publicSnapshotDuckDbOwner: runnerOptions.publicSnapshotDuckDbOwner,
    signal: queryOptions.signal,
  };
  return queryOptions.returnType === "parquet"
    ? DuckDbClient.runRawQuery(queryOptions.rawSql, {
        ...duckDbQueryOptions,
        returnType: "parquet",
      })
    : DuckDbClient.runRawQuery<RowObject>(
        queryOptions.rawSql,
        duckDbQueryOptions,
      );
}

/**
 * Every dataset the query must load: the ones it names, plus every dataset a
 * concept it names contributes from.
 *
 * The union runs through `expandRelationRefs` rather than a bare concat so the
 * result is sorted and de-duplicated, which is what lets it be hashed into a
 * cache key later. The session's own answer is kept as the dataset half because
 * that answer is the workspace allowlist: this must widen the set with
 * contributors the session already authorized, never with anything it did not.
 */
function _getExpandedQueryDependencies(
  options: Readonly<{
    datasetIds: readonly Dataset.Id[];
    conceptRelations: readonly ConceptRelationPlan[];
  }>,
): Dataset.Id[] {
  return expandRelationRefs({
    refs: options.datasetIds.map((id) => {
      return { kind: "dataset", id } as const;
    }),
    conceptRelations: options.conceptRelations,
  }).flatMap((ref) => {
    // Only the datasets: a concept relation is built rather than loaded, so it
    // is not a dependency the dataset machinery below can act on.
    return ref.kind === "dataset" ? [ref.id] : [];
  });
}

/**
 * The names a query's lease must cover.
 *
 * A concept's spine is a DuckDB table like any other, and `loadCsv` coordinates
 * on the table name it is handed, so the spine's name has to be in the lease or
 * the load is refused as insufficiently leased. Its concept view needs no
 * entry: `CREATE OR REPLACE VIEW` names no dataset, so its own coordination set
 * is empty.
 *
 * Known limitation, and it fails loudly rather than quietly: a nested
 * virtual-dataset query that names a concept the outer query does not will be
 * refused, because the outer lease was taken before that concept was known. No
 * demo path reaches it, and the error names the lease rather than corrupting a
 * relation.
 */
function _getLeaseNames(
  options: Readonly<{
    datasetIds: readonly Dataset.Id[];
    conceptRelations: readonly ConceptRelationPlan[];
  }>,
): string[] {
  return [
    ...options.datasetIds,
    ...options.conceptRelations.map((plan) => {
      return getConceptSpineTableNameFromRef(plan.ref);
    }),
  ];
}

/**
 * Plans the concept relations a query names, with the caller's spine
 * restrictions. A session without a planner cannot narrow a spine, so it
 * refuses a restriction instead of answering unrestricted.
 */
async function _getConceptRelationPlans(
  options: Readonly<{
    runnerOptions: QetlRunnerOptions;
    queryOptions: RunQetlQueryOptions;
  }>,
): Promise<ConceptRelationPlan[]> {
  const { planConceptRelations } = options.runnerOptions;
  const conceptSpineRestrictions =
    options.queryOptions.conceptSpineRestrictions ?? [];
  if (planConceptRelations === undefined) {
    if (conceptSpineRestrictions.length > 0) {
      throw new Error(
        "This query session cannot plan concepts, so it cannot restrict a " +
          "concept's records.",
      );
    }
    return [];
  }
  return await planConceptRelations({
    rawSql: options.queryOptions.rawSql,
    conceptSpineRestrictions,
  });
}

/** The options the leased part of one query runs with. */
function _toLeasedQueryOptions(
  options: Readonly<{
    queryOptions: RunQetlQueryOptions;
    datasetDuckDbLease: DatasetDuckDbLease;
    queryDependencies: readonly Dataset.Id[];
    conceptRelations: readonly ConceptRelationPlan[];
  }>,
): RunLeasedQueryOptions {
  const { queryOptions } = options;
  return {
    datasetDuckDbLease: options.datasetDuckDbLease,
    queryDependencies: options.queryDependencies,
    conceptRelations: options.conceptRelations,
    rawSql: queryOptions.rawSql,
    returnType: queryOptions.returnType ?? "js",
    signal: queryOptions.signal,
    neededColumnsByDatasetId: queryOptions.neededColumnsByDatasetId,
    onRelationFetched: queryOptions.onRelationFetched,
  };
}

async function _runQuery<RowObject extends UnknownObject = UnknownRow>(
  options: Readonly<{
    runnerOptions: QetlRunnerOptions;
    queryOptions: RunQetlQueryOptions;
    runQuery: QetlRunQuery;
  }>,
): Promise<Blob | QueryResult.T<RowObject>> {
  options.queryOptions.signal?.throwIfAborted();
  const namedDatasetIds = await options.runnerOptions.getQueryDependencies(
    options.queryOptions.rawSql,
  );
  const conceptRelations = await _getConceptRelationPlans(options);
  const queryDependencies = _getExpandedQueryDependencies({
    datasetIds: namedDatasetIds,
    conceptRelations,
  });
  const leaseDatasetIds = options.queryOptions.datasetDuckDbLease
    ? queryDependencies
    : ((await options.runnerOptions.getDuckDbLeaseDatasetIds?.(
        queryDependencies,
      )) ?? queryDependencies);
  return DatasetDuckDbCoordinator.runCoordinatedDatasetDuckDbOperation({
    datasetIds: _getLeaseNames({
      datasetIds: leaseDatasetIds,
      conceptRelations,
    }),
    lease: options.queryOptions.datasetDuckDbLease,
    operation: (datasetDuckDbLease) => {
      return _runLeasedQuery<RowObject>({
        runnerOptions: options.runnerOptions,
        runQuery: options.runQuery,
        queryOptions: _toLeasedQueryOptions({
          queryOptions: options.queryOptions,
          datasetDuckDbLease,
          queryDependencies,
          conceptRelations,
        }),
      });
    },
  });
}

/** Builds the `runQuery` a Qetl client exposes from its runner policy. */
export function createQetlQueryRunner(
  runnerOptions: Readonly<QetlRunnerOptions>,
): QetlRunQuery {
  const runQuery = (queryOptions: Readonly<RunQetlQueryOptions>) => {
    return _runQuery({ runnerOptions, queryOptions, runQuery });
  };
  return runQuery as QetlRunQuery;
}
