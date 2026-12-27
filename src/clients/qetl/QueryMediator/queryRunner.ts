import { DatasetDuckDbCoordinator } from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";
import { DuckDbClient } from "@/clients/DuckDbClient/DuckDbClient";
import { CircularVirtualDatasetDependencyError } from "@/clients/qetl/QueryMediator/CircularVirtualDatasetDependencyError";
import { loadConceptRelations } from "@/clients/qetl/QueryMediator/conceptRelation/loadConceptRelations";
import { getConceptSpineTableNameFromRef } from "@/clients/qetl/QueryMediator/conceptRelation/loadConceptSpine/loadConceptSpine";
import { expandRelationRefs } from "@/clients/qetl/QueryMediator/expandRelationRefs/expandRelationRefs";
import { isRebuildingVirtualDatasets } from "@/clients/qetl/QueryMediator/isRebuildingVirtualDatasets/isRebuildingVirtualDatasets";
import { loadQueryRelations } from "@/clients/qetl/QueryMediator/queryRunnerRelationLoading";
import type { VirtualDataset } from "$/models/datasets/VirtualDataset/VirtualDataset";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { QueryResult } from "$/models/queries/QueryResult/QueryResult";
import type { DatasetDuckDbLease } from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";
import type { UnknownRow } from "@/clients/DuckDbClient/DuckDbClient";
import type { ConceptRelationPlan } from "@/clients/qetl/QueryMediator/conceptRelation/conceptRelation.types";
import type {
  QetlRunnerOptions,
  QetlRunQuery,
  RunLeasedQueryOptions,
  RunQetlQueryOptions,
} from "@/clients/qetl/QueryMediator/QueryMediator.types";
import type { UnknownObject } from "@avandar/utils";

type NestedQueryContext = {
  freshVirtualRecordsByDatasetId?: Map<Dataset.Id, VirtualDataset.T>;
  rebuiltBlobs: Map<string, Promise<Blob | QueryResult.T<UnknownRow>>>;
  includeNestedConceptLeases: boolean;
  canRetryWithConceptLeases: boolean;
};

class _UncoveredNestedConceptLeaseError extends Error {}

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
  await loadQueryRelations(options);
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
 * The names a query's lease must cover: every dataset dependency plus each
 * concept spine table name.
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
    if (options.queryOptions.assertQueryRelations) {
      throw new Error("This query session cannot validate concept relations.");
    }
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

type ToLeasedQueryOptions = {
  context: NestedQueryContext;
  queryOptions: RunQetlQueryOptions;
  datasetDuckDbLease: DatasetDuckDbLease;
  queryDependencies: readonly Dataset.Id[];
  conceptRelations: readonly ConceptRelationPlan[];
};

/** The options the leased part of one query runs with. */
function _toLeasedQueryOptions(
  options: Readonly<ToLeasedQueryOptions>,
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
    rebuildVirtualDatasets: queryOptions.rebuildVirtualDatasets,
    assertQueryRelations: queryOptions.assertQueryRelations,
    derivedDatasetId: queryOptions.derivedDatasetId,
    isNestedQuery: queryOptions.isNestedQuery,
    freshVirtualRecordsByDatasetId:
      options.context.freshVirtualRecordsByDatasetId,
  };
}

type CoordinatedLeaseOptions = {
  context: NestedQueryContext;
  runnerOptions: QetlRunnerOptions;
  queryOptions: RunQetlQueryOptions;
  queryDependencies: readonly Dataset.Id[];
  conceptRelations: readonly ConceptRelationPlan[];
};

async function _getCoordinatedLeaseIds(
  options: Readonly<CoordinatedLeaseOptions>,
): Promise<string[]> {
  const { runnerOptions, queryOptions, queryDependencies, conceptRelations } =
    options;
  const leaseDatasetIds = queryOptions.datasetDuckDbLease
    ? queryDependencies
    : ((await runnerOptions.getDuckDbLeaseDatasetIds?.(queryDependencies)) ??
      queryDependencies);
  // Nested virtual queries reuse this lease and may name any workspace concept.
  const nestedConceptIds =
    options.context.includeNestedConceptLeases &&
    !queryOptions.datasetDuckDbLease
      ? ((await runnerOptions.getDuckDbLeaseConceptIds?.(queryDependencies)) ??
        [])
      : [];
  return [
    ..._getLeaseNames({ datasetIds: leaseDatasetIds, conceptRelations }),
    ...nestedConceptIds.map((id) => {
      return getConceptSpineTableNameFromRef({ kind: "concept", id });
    }),
  ];
}

async function _runQuery<RowObject extends UnknownObject = UnknownRow>(
  options: Readonly<{
    runnerOptions: QetlRunnerOptions;
    queryOptions: RunQetlQueryOptions;
    runQuery: QetlRunQuery;
    context: NestedQueryContext;
  }>,
): Promise<Blob | QueryResult.T<RowObject>> {
  const { queryOptions, runnerOptions, runQuery } = options;
  queryOptions.signal?.throwIfAborted();
  const namedDatasetIds = await runnerOptions.getQueryDependencies(
    queryOptions.rawSql,
  );
  const conceptRelations = await _getConceptRelationPlans(options);
  await queryOptions.assertQueryRelations?.({
    conceptRelations,
    namedDatasetIds,
    rawSql: queryOptions.rawSql,
    isNested: queryOptions.isNestedQuery === true,
    derivedDatasetId: queryOptions.derivedDatasetId,
  });
  const heldLease = queryOptions.datasetDuckDbLease;
  if (
    options.context.canRetryWithConceptLeases &&
    heldLease !== undefined &&
    conceptRelations.some((plan) => {
      return !heldLease.datasetIds.has(getConceptSpineTableNameFromRef(plan.ref));
    })
  ) {
    throw new _UncoveredNestedConceptLeaseError();
  }
  const queryDependencies = _getExpandedQueryDependencies({
    datasetIds: namedDatasetIds,
    conceptRelations,
  });
  const datasetIds = await _getCoordinatedLeaseIds({
    context: options.context,
    runnerOptions,
    queryOptions,
    queryDependencies,
    conceptRelations,
  });
  return _runCoordinatedLeasedQuery<RowObject>({
    datasetIds,
    runnerOptions,
    runQuery,
    queryOptions,
    queryDependencies,
    conceptRelations,
    context: options.context,
  });
}

type RunCoordinatedLeasedQueryOptions = {
  context: NestedQueryContext;
  datasetIds: readonly string[];
  runnerOptions: QetlRunnerOptions;
  runQuery: QetlRunQuery;
  queryOptions: RunQetlQueryOptions;
  queryDependencies: readonly Dataset.Id[];
  conceptRelations: readonly ConceptRelationPlan[];
};

function _runCoordinatedLeasedQuery<
  RowObject extends UnknownObject = UnknownRow,
>(
  options: Readonly<RunCoordinatedLeasedQueryOptions>,
): Promise<Blob | QueryResult.T<RowObject>> {
  return DatasetDuckDbCoordinator.runCoordinatedDatasetDuckDbOperation({
    datasetIds: options.datasetIds,
    lease: options.queryOptions.datasetDuckDbLease,
    operation: (datasetDuckDbLease) => {
      return _runLeasedQuery<RowObject>({
        runnerOptions: options.runnerOptions,
        runQuery: options.runQuery,
        queryOptions: _toLeasedQueryOptions({
          context: options.context,
          queryOptions: options.queryOptions,
          datasetDuckDbLease,
          queryDependencies: options.queryDependencies,
          conceptRelations: options.conceptRelations,
        }),
      });
    },
  });
}

/** Runs nested queries with path checks and per-execution rebuild promises. */
function _runWithNestedQueries({
  runnerOptions,
  queryOptions,
  activeDatasetIds,
  context,
}: Readonly<{
  runnerOptions: QetlRunnerOptions;
  queryOptions: RunQetlQueryOptions;
  activeDatasetIds: readonly Dataset.Id[];
  context: NestedQueryContext;
}>): Promise<Blob | QueryResult.T<UnknownRow>> {
  const runNestedQuery = (nestedOptions: Readonly<RunQetlQueryOptions>) => {
    const datasetId = nestedOptions.derivedDatasetId;
    if (datasetId !== undefined && activeDatasetIds.includes(datasetId)) {
      throw new CircularVirtualDatasetDependencyError(datasetId);
    }
    const assertionRootId = queryOptions.derivedDatasetId ?? datasetId;
    const rebuildKey =
      isRebuildingVirtualDatasets(queryOptions) &&
      nestedOptions.returnType === "parquet" &&
      datasetId !== undefined
        ? queryOptions.assertQueryRelations === undefined
          ? datasetId
          : `${assertionRootId}:${datasetId}`
        : undefined;
    const cached =
      rebuildKey === undefined
        ? undefined
        : context.rebuiltBlobs.get(rebuildKey);
    if (cached !== undefined) {
      return cached;
    }
    const running = _runWithNestedQueries({
      runnerOptions,
      context,
      activeDatasetIds:
        datasetId === undefined
          ? activeDatasetIds
          : [...activeDatasetIds, datasetId],
      queryOptions: {
        ...nestedOptions,
        isNestedQuery: true,
        derivedDatasetId:
          queryOptions.derivedDatasetId ?? nestedOptions.derivedDatasetId,
        rebuildVirtualDatasets: queryOptions.rebuildVirtualDatasets,
        ...(queryOptions.assertQueryRelations
          ? { assertQueryRelations: queryOptions.assertQueryRelations }
          : {}),
      },
    });
    if (rebuildKey !== undefined) {
      context.rebuiltBlobs.set(rebuildKey, running);
    }
    return running;
  };
  return _runQuery({
    context,
    runnerOptions,
    queryOptions,
    runQuery: runNestedQuery as QetlRunQuery,
  });
}

/** Builds the `runQuery` a Qetl client exposes from its runner policy. */
export function createQetlQueryRunner(
  runnerOptions: Readonly<QetlRunnerOptions>,
): QetlRunQuery {
  const runQuery = async (queryOptions: Readonly<RunQetlQueryOptions>) => {
    const includeNestedConceptLeases = isRebuildingVirtualDatasets(queryOptions);
    const canRetryWithConceptLeases =
      !includeNestedConceptLeases &&
      queryOptions.datasetDuckDbLease === undefined &&
      runnerOptions.getDuckDbLeaseConceptIds !== undefined;
    const context: NestedQueryContext = {
      freshVirtualRecordsByDatasetId:
        includeNestedConceptLeases ? new Map() : undefined,
      rebuiltBlobs: new Map(),
      includeNestedConceptLeases,
      canRetryWithConceptLeases,
    };
    try {
      return await _runWithNestedQueries({
        runnerOptions,
        queryOptions,
        activeDatasetIds: [],
        context,
      });
    } catch (error) {
      if (
        !(error instanceof _UncoveredNestedConceptLeaseError) ||
        !canRetryWithConceptLeases
      ) {
        throw error;
      }
      return await _runWithNestedQueries({
        runnerOptions,
        queryOptions,
        activeDatasetIds: [],
        context: {
          rebuiltBlobs: new Map(),
          includeNestedConceptLeases: true,
          canRetryWithConceptLeases: false,
        },
      });
    }
  };
  return runQuery as QetlRunQuery;
}
