import { DatasetDuckDbCoordinator } from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";
import { DuckDbClient } from "@/clients/DuckDbClient/DuckDbClient";
import { CircularVirtualDatasetDependencyError } from "@/clients/qetl/QueryMediator/CircularVirtualDatasetDependencyError";
import { loadConceptRelations } from "@/clients/qetl/QueryMediator/conceptRelation/loadConceptRelations";
import { getConceptSpineTableNameFromRef } from "@/clients/qetl/QueryMediator/conceptRelation/loadConceptSpine/loadConceptSpine";
import { createNestedQueryContext } from "@/clients/qetl/QueryMediator/createNestedQueryContext";
import { expandRelationRefs } from "@/clients/qetl/QueryMediator/expandRelationRefs/expandRelationRefs";
import { isRebuildingVirtualDatasets } from "@/clients/qetl/QueryMediator/isRebuildingVirtualDatasets/isRebuildingVirtualDatasets";
import { loadQueryRelations } from "@/clients/qetl/QueryMediator/queryRunnerRelationLoading";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { QueryResult } from "$/models/queries/QueryResult/QueryResult";
import type { DatasetDuckDbLease } from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";
import type { UnknownRow } from "@/clients/DuckDbClient/DuckDbClient";
import type { ConceptRelationPlan } from "@/clients/qetl/QueryMediator/conceptRelation/conceptRelation.types";
import type { NestedQueryContext } from "@/clients/qetl/QueryMediator/createNestedQueryContext";
import type {
  QetlRunnerOptions,
  QetlRunQuery,
  RunLeasedQueryOptions,
  RunQetlQueryOptions,
} from "@/clients/qetl/QueryMediator/QueryMediator.types";
import type { UnknownObject } from "@avandar/utils";

class _UncoveredNestedConceptLeaseError extends Error {}

async function _runLeasedQuery<RowObject extends UnknownObject>(
  options: Readonly<{
    runnerOptions: QetlRunnerOptions;
    queryOptions: RunLeasedQueryOptions;
    runQuery: QetlRunQuery;
  }>,
): Promise<Blob | QueryResult.T<RowObject>> {
  const { runnerOptions, queryOptions } = options;
  const readerSignal = queryOptions.virtualDatasetSnapshot
    ? queryOptions.signal
    : undefined;
  // Queuing for the lease can outlive the reader's authorization.
  readerSignal?.throwIfAborted();
  await runnerOptions.prepareDuckDbDatasets?.({
    datasetIds: queryOptions.queryDependencies,
    datasetDuckDbLease: queryOptions.datasetDuckDbLease,
  });
  readerSignal?.throwIfAborted();
  await loadQueryRelations(options);
  readerSignal?.throwIfAborted();
  // Strictly after the datasets: a concept's view reads their `ava_rows_`
  // views, and DuckDB binds a view's sources when it is defined.
  await loadConceptRelations({
    conceptRelations: queryOptions.conceptRelations,
    datasetDuckDbLease: queryOptions.datasetDuckDbLease,
    ...(readerSignal ? { signal: readerSignal } : {}),
  });
  readerSignal?.throwIfAborted();
  const duckDbQueryOptions = {
    datasetDuckDbLease: queryOptions.datasetDuckDbLease,
    datasetTableReadMode: runnerOptions.duckDbReadMode,
    publicSnapshotDuckDbOwner: runnerOptions.publicSnapshotDuckDbOwner,
    signal: queryOptions.signal,
    ...(queryOptions.includeStatementDiagnostics && !queryOptions.isNestedQuery
      ? { includeStatementDiagnostics: true }
      : {}),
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

function _getExpandedQueryDependencies(
  options: Readonly<{
    datasetIds: readonly Dataset.Id[];
    conceptRelations: readonly ConceptRelationPlan[];
  }>,
): Dataset.Id[] {
  const refs = options.datasetIds.map((id) => {
    return { kind: "dataset", id } as const;
  });
  return expandRelationRefs({
    refs,
    conceptRelations: options.conceptRelations,
  }).flatMap((ref) => {
    return ref.kind === "dataset" ? [ref.id] : [];
  });
}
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

type LeasedQueryBase = {
  context: NestedQueryContext;
  queryOptions: RunQetlQueryOptions;
  queryDependencies: readonly Dataset.Id[];
  conceptRelations: readonly ConceptRelationPlan[];
};
type ToLeasedQueryOptions = LeasedQueryBase & {
  datasetDuckDbLease: DatasetDuckDbLease;
};
function _toLeasedQueryOptions(
  options: Readonly<ToLeasedQueryOptions>,
): RunLeasedQueryOptions {
  const { queryOptions } = options;
  return {
    ...queryOptions,
    datasetDuckDbLease: options.datasetDuckDbLease,
    queryDependencies: options.queryDependencies,
    conceptRelations: options.conceptRelations,
    returnType: queryOptions.returnType ?? "js",
    freshVirtualRecordsByDatasetId:
      options.context.freshVirtualRecordsByDatasetId,
    freshColumnCatalog: options.context.freshColumnCatalog,
  };
}
type CoordinatedLeaseOptions = LeasedQueryBase & {
  runnerOptions: QetlRunnerOptions;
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

function _assertNestedConceptLeases(options: {
  context: NestedQueryContext;
  heldLease: RunQetlQueryOptions["datasetDuckDbLease"];
  conceptRelations: readonly ConceptRelationPlan[];
}): void {
  const { context, heldLease, conceptRelations } = options;
  if (
    context.canRetryWithConceptLeases &&
    heldLease !== undefined &&
    conceptRelations.some((plan) => {
      return !heldLease.datasetIds.has(
        getConceptSpineTableNameFromRef(plan.ref),
      );
    })
  ) {
    throw new _UncoveredNestedConceptLeaseError();
  }
}

async function _runQuery<RowObject extends UnknownObject = UnknownRow>(
  options: Readonly<{
    runnerOptions: QetlRunnerOptions;
    queryOptions: RunQetlQueryOptions;
    runQuery: QetlRunQuery;
    context: NestedQueryContext;
  }>,
): Promise<Blob | QueryResult.T<RowObject>> {
  const { queryOptions, runnerOptions, runQuery, context } = options;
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
  _assertNestedConceptLeases({
    context,
    heldLease: queryOptions.datasetDuckDbLease,
    conceptRelations,
  });
  const queryDependencies = _getExpandedQueryDependencies({
    datasetIds: namedDatasetIds,
    conceptRelations,
  });
  const base = {
    context,
    runnerOptions,
    queryOptions,
    queryDependencies,
    conceptRelations,
  };
  const datasetIds = await _getCoordinatedLeaseIds(base);
  return _runCoordinatedLeasedQuery<RowObject>({
    ...base,
    datasetIds,
    runQuery,
  });
}

type RunCoordinatedLeasedQueryOptions = CoordinatedLeaseOptions & {
  datasetIds: readonly string[];
  runQuery: QetlRunQuery;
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

function _getRebuildKey(options: {
  queryOptions: RunQetlQueryOptions;
  nestedOptions: RunQetlQueryOptions;
}): string | undefined {
  const { queryOptions, nestedOptions } = options;
  const datasetId = nestedOptions.derivedDatasetId;
  if (
    !isRebuildingVirtualDatasets(queryOptions) ||
    nestedOptions.returnType !== "parquet" ||
    datasetId === undefined
  ) {
    return undefined;
  }
  const assertionRootId = queryOptions.derivedDatasetId ?? datasetId;
  return queryOptions.assertQueryRelations === undefined
    ? datasetId
    : `${assertionRootId}:${datasetId}`;
}

function _toNestedQueryOptions(options: {
  queryOptions: RunQetlQueryOptions;
  nestedOptions: RunQetlQueryOptions;
}): RunQetlQueryOptions {
  const { queryOptions, nestedOptions } = options;
  return {
    ...nestedOptions,
    isNestedQuery: true,
    derivedDatasetId:
      queryOptions.derivedDatasetId ?? nestedOptions.derivedDatasetId,
    rebuildVirtualDatasets: queryOptions.rebuildVirtualDatasets,
    virtualDatasetSnapshot: queryOptions.virtualDatasetSnapshot,
    ...(queryOptions.virtualDatasetSnapshot && queryOptions.signal
      ? {
          signal: nestedOptions.signal
            ? AbortSignal.any([queryOptions.signal, nestedOptions.signal])
            : queryOptions.signal,
        }
      : {}),
    ...(queryOptions.assertQueryRelations
      ? { assertQueryRelations: queryOptions.assertQueryRelations }
      : {}),
  };
}
/** Runs nested queries with path checks and per-execution rebuild promises. */
function _runWithNestedQueries(
  params: Readonly<{
    runnerOptions: QetlRunnerOptions;
    queryOptions: RunQetlQueryOptions;
    activeDatasetIds: readonly Dataset.Id[];
    context: NestedQueryContext;
  }>,
): Promise<Blob | QueryResult.T<UnknownRow>> {
  const { runnerOptions, queryOptions, activeDatasetIds, context } = params;
  const runNestedQuery = (nestedOptions: Readonly<RunQetlQueryOptions>) => {
    if (queryOptions.virtualDatasetSnapshot) {
      queryOptions.signal?.throwIfAborted();
    }
    const datasetId = nestedOptions.derivedDatasetId;
    if (datasetId !== undefined && activeDatasetIds.includes(datasetId)) {
      throw new CircularVirtualDatasetDependencyError(datasetId);
    }
    const rebuildKey = _getRebuildKey({ queryOptions, nestedOptions });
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
      queryOptions: _toNestedQueryOptions({ queryOptions, nestedOptions }),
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
  const runQuery = async (options: Readonly<RunQetlQueryOptions>) => {
    // A cancelled view ends one request. Only a denial ends the grant.
    const revocation = options.virtualDatasetSnapshot?.revocation.signal;
    const queryOptions = revocation
      ? {
          ...options,
          signal: options.signal
            ? AbortSignal.any([revocation, options.signal])
            : revocation,
        }
      : options;
    const context = createNestedQueryContext({ runnerOptions, queryOptions });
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
        !context.canRetryWithConceptLeases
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
