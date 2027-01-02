import { DatasetDuckDbCoordinator } from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";
import { DuckDbClient } from "@/clients/DuckDbClient/DuckDbClient";
import { loadConceptRelations } from "@/clients/qetl/QueryMediator/conceptRelation/loadConceptRelations";
import { QueryAttempt } from "@/clients/qetl/QueryMediator/QueryAttempt/QueryAttempt";
import {
  commitQueryAttempt,
  retireObsoleteAttempt,
} from "@/clients/qetl/QueryMediator/QueryAttempt/settleQueryAttempt";
import {
  getCoordinatedLeaseIds,
  prepareAuthorizedQueryPlan,
} from "@/clients/qetl/QueryMediator/queryRunnerPlanning";
import { loadQueryRelations } from "@/clients/qetl/QueryMediator/queryRunnerRelationLoading";
import {
  assertDependencyTicketsCurrent,
  assertQueryScopeCurrent,
  LocationSnapshotObsoleteError,
  runWithLeasedScopeGuard,
} from "@/clients/qetl/QueryMediator/queryScopeGuards";
import { createScopeLinkedQuerySignal } from "@/clients/qetl/QueryMediator/scopeLinkedQuerySignal";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { QueryResult } from "$/models/queries/QueryResult/QueryResult";
import type { DatasetDuckDbLease } from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";
import type { UnknownRow } from "@/clients/DuckDbClient/DuckDbClient";
import type { LocationReadScopeTicket } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import type { ConceptRelationPlan } from "@/clients/qetl/QueryMediator/conceptRelation/conceptRelation.types";
import type { QueryAttemptGuard } from "@/clients/qetl/QueryMediator/QueryAttempt/settleQueryAttempt";
import type {
  QetlRunnerOptions,
  QetlRunQuery,
  RunLeasedQueryOptions,
  RunQetlQueryOptions,
} from "@/clients/qetl/QueryMediator/QueryMediator.types";
import type { QueryScopeGuardOptions } from "@/clients/qetl/QueryMediator/queryScopeGuards";
import type { UnknownObject } from "@avandar/utils";

async function _runFinalDuckDbQuery<RowObject extends UnknownObject>(
  options: Readonly<{
    runnerOptions: QetlRunnerOptions;
    queryOptions: RunLeasedQueryOptions;
    signal: AbortSignal | undefined;
  }>,
): Promise<Blob | QueryResult.T<RowObject>> {
  const { runnerOptions, queryOptions, signal } = options;
  const duckDbQueryOptions = {
    datasetDuckDbLease: queryOptions.datasetDuckDbLease,
    datasetTableReadMode: runnerOptions.duckDbReadMode,
    publicSnapshotDuckDbOwner: runnerOptions.publicSnapshotDuckDbOwner,
    signal,
  };
  return queryOptions.returnType === "parquet"
    ? await DuckDbClient.runRawQuery(queryOptions.rawSql, {
        ...duckDbQueryOptions,
        returnType: "parquet",
      })
    : await DuckDbClient.runRawQuery<RowObject>(
        queryOptions.rawSql,
        duckDbQueryOptions,
      );
}

/** Runs one nested query as part of the attempt that needs its rows. */
type RunNestedQuery = (
  options: Readonly<{
    attempt: QueryAttempt;
    nestedOptions: RunQetlQueryOptions;
  }>,
) => Promise<Blob | QueryResult.T<UnknownRow>>;

/** Which attempt a nested query belongs to, and the dataset it rebuilds. */
type QueryNesting = Readonly<{
  materializedDatasetId: Dataset.Id | undefined;
  parent: QueryAttempt;
}>;

type LeasedQueryContext = Readonly<{
  nesting: QueryNesting | undefined;
  runnerOptions: QetlRunnerOptions;
  queryOptions: RunLeasedQueryOptions;
  runNestedQuery: RunNestedQuery;
}>;

async function _executeScopedFinalSql<RowObject extends UnknownObject>(
  options: Readonly<{
    runnerOptions: QetlRunnerOptions;
    queryOptions: RunLeasedQueryOptions;
    guard: QueryAttemptGuard;
  }>,
): Promise<Blob | QueryResult.T<RowObject>> {
  const { runnerOptions, queryOptions, guard } = options;
  const { signal, cleanup } = createScopeLinkedQuerySignal({
    ...guard,
    signal: queryOptions.signal,
  });
  try {
    return await runWithLeasedScopeGuard({
      ...guard,
      operation: () => {
        return _runFinalDuckDbQuery<RowObject>({
          runnerOptions,
          queryOptions,
          signal,
        });
      },
    });
  } finally {
    cleanup();
  }
}

/** The `runQuery` an attempt's nested acquisitions run their SQL through. */
function _makeNestedRunQuery(
  options: Readonly<{ attempt: QueryAttempt; runNestedQuery: RunNestedQuery }>,
): QetlRunQuery {
  const { attempt, runNestedQuery } = options;
  return ((nestedOptions: Readonly<RunQetlQueryOptions>) => {
    return runNestedQuery({ attempt, nestedOptions });
  }) as QetlRunQuery;
}

async function _runLeasedQueryAttempt<RowObject extends UnknownObject>(
  options: LeasedQueryContext &
    Readonly<{ attempt: QueryAttempt; scopeGuard: QueryScopeGuardOptions }>,
): Promise<Blob | QueryResult.T<RowObject>> {
  const { attempt, nesting, queryOptions } = options;
  const { locationSources, snapshotProofsByDatasetId } =
    await loadQueryRelations({
      attempt,
      queryOptions,
      runQuery: _makeNestedRunQuery(options),
      runnerOptions: options.runnerOptions,
    });
  const guard: QueryAttemptGuard = {
    ...options.scopeGuard,
    datasetIds: queryOptions.queryDependencies,
    datasetDuckDbLease: queryOptions.datasetDuckDbLease,
    nestedReads: attempt.nestedReads,
    snapshotProofsByDatasetId,
  };
  // Strictly after the datasets: a concept's view reads their `ava_rows_`
  // views, and DuckDB binds a view's sources when it is defined.
  await runWithLeasedScopeGuard({
    ...guard,
    operation: () => {
      return loadConceptRelations({
        conceptRelations: queryOptions.conceptRelations,
        datasetDuckDbLease: queryOptions.datasetDuckDbLease,
      });
    },
  });
  const result = await _executeScopedFinalSql<RowObject>({ ...options, guard });
  if (nesting === undefined) {
    await commitQueryAttempt({ ...options, guard });
    return result;
  }
  QueryAttempt.mergeIntoParent({
    attempt,
    materializedDatasetId: nesting.materializedDatasetId,
    ownRead: {
      snapshotProofsByDatasetId,
      ticketsByDatasetId: options.scopeGuard.ticketsByDatasetId,
    },
    parent: nesting.parent,
    sources: locationSources,
  });
  return result;
}

async function _runLeasedQuery<RowObject extends UnknownObject>(
  options: LeasedQueryContext,
): Promise<Blob | QueryResult.T<RowObject>> {
  const { runnerOptions, queryOptions } = options;
  const scopeGuard = {
    workspaceAuthorization: runnerOptions.workspaceAuthorization,
    ticketsByDatasetId: queryOptions.locationReadScopeTicketsByDatasetId,
  };
  assertQueryScopeCurrent(scopeGuard);
  await runnerOptions.prepareDuckDbDatasets?.({
    datasetIds: queryOptions.queryDependencies,
    datasetDuckDbLease: queryOptions.datasetDuckDbLease,
  });
  for (let attemptIndex = 0; attemptIndex < 2; attemptIndex += 1) {
    const attempt = QueryAttempt.create(options.nesting?.parent);
    try {
      return await _runLeasedQueryAttempt<RowObject>({
        ...options,
        attempt,
        scopeGuard,
      });
    } catch (error: unknown) {
      await retireObsoleteAttempt({ attempt, error, queryOptions, scopeGuard });
      if (!(error instanceof LocationSnapshotObsoleteError)) {
        throw error;
      }
      assertQueryScopeCurrent(scopeGuard);
      queryOptions.signal?.throwIfAborted();
      if (attemptIndex > 0) {
        throw error;
      }
    }
  }
  throw new LocationSnapshotObsoleteError(queryOptions.queryDependencies);
}

type ToLeasedQueryOptions = Readonly<{
  queryOptions: RunQetlQueryOptions;
  datasetDuckDbLease: DatasetDuckDbLease;
  queryDependencies: readonly Dataset.Id[];
  conceptRelations: readonly ConceptRelationPlan[];
  locationReadScopeTicketsByDatasetId?: Readonly<
    Record<string, LocationReadScopeTicket>
  >;
}>;

/** The options the leased part of one query runs with. */
function _toLeasedQueryOptions(
  options: ToLeasedQueryOptions,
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
    locationReadScopeTicketsByDatasetId:
      options.locationReadScopeTicketsByDatasetId,
    assertQueryRelations: queryOptions.assertQueryRelations,
    derivedDatasetId: queryOptions.derivedDatasetId,
    isNestedQuery: queryOptions.isNestedQuery,
    requireCompleteLocationSources: queryOptions.requireCompleteLocationSources,
    onLocationSourcesRead: queryOptions.onLocationSourcesRead,
  };
}

type RunQueryOptions = Readonly<{
  nesting: QueryNesting | undefined;
  runnerOptions: QetlRunnerOptions;
  queryOptions: RunQetlQueryOptions;
  runNestedQuery: RunNestedQuery;
}>;

async function _runQuery<RowObject extends UnknownObject = UnknownRow>(
  options: RunQueryOptions,
): Promise<Blob | QueryResult.T<RowObject>> {
  const { queryOptions, runnerOptions } = options;
  const {
    conceptRelations,
    locationReadScopeTicketsByDatasetId,
    queryDependencies,
  } = await prepareAuthorizedQueryPlan(options);
  const datasetIds = await getCoordinatedLeaseIds({
    runnerOptions,
    queryOptions,
    queryDependencies,
    conceptRelations,
  });
  assertDependencyTicketsCurrent(locationReadScopeTicketsByDatasetId);
  return _runCoordinatedLeasedQuery<RowObject>({
    ...options,
    datasetIds,
    queryDependencies,
    conceptRelations,
    locationReadScopeTicketsByDatasetId,
  });
}

type RunCoordinatedLeasedQueryOptions = RunQueryOptions & {
  datasetIds: readonly string[];
  queryDependencies: readonly Dataset.Id[];
  conceptRelations: readonly ConceptRelationPlan[];
  locationReadScopeTicketsByDatasetId?: Readonly<
    Record<string, LocationReadScopeTicket>
  >;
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
        nesting: options.nesting,
        runnerOptions: options.runnerOptions,
        runNestedQuery: options.runNestedQuery,
        queryOptions: _toLeasedQueryOptions({
          queryOptions: options.queryOptions,
          datasetDuckDbLease,
          queryDependencies: options.queryDependencies,
          conceptRelations: options.conceptRelations,
          locationReadScopeTicketsByDatasetId:
            options.locationReadScopeTicketsByDatasetId,
        }),
      });
    },
  });
}

/**
 * The options a nested query runs with. The outer query's policy assertion and
 * completeness requirement belong to the whole execution, so they apply to
 * every dataset it materializes. Its source check is not passed down: the outer
 * query reports one that covers the nested reads.
 */
function _inheritQueryGuards(
  options: Readonly<{
    nestedOptions: RunQetlQueryOptions;
    queryOptions: RunQetlQueryOptions;
  }>,
): RunQetlQueryOptions {
  const { nestedOptions, queryOptions } = options;
  return {
    ...nestedOptions,
    isNestedQuery: true,
    derivedDatasetId:
      queryOptions.derivedDatasetId ?? nestedOptions.derivedDatasetId,
    ...(queryOptions.requireCompleteLocationSources
      ? { requireCompleteLocationSources: true }
      : {}),
    ...(queryOptions.assertQueryRelations
      ? { assertQueryRelations: queryOptions.assertQueryRelations }
      : {}),
  };
}

/** Builds the `runQuery` a Qetl client exposes from its runner policy. */
export function createQetlQueryRunner(
  runnerOptions: Readonly<QetlRunnerOptions>,
): QetlRunQuery {
  const runNestableQuery = (
    options: Readonly<{
      nesting?: QueryNesting;
      queryOptions: RunQetlQueryOptions;
    }>,
  ): Promise<Blob | QueryResult.T<UnknownRow>> => {
    return _runQuery({
      nesting: options.nesting,
      runnerOptions,
      queryOptions: options.queryOptions,
      runNestedQuery: ({ attempt, nestedOptions }) => {
        return runNestableQuery({
          nesting: {
            materializedDatasetId: nestedOptions.derivedDatasetId,
            parent: attempt,
          },
          queryOptions: _inheritQueryGuards({
            nestedOptions,
            queryOptions: options.queryOptions,
          }),
        });
      },
    });
  };
  return ((queryOptions: Readonly<RunQetlQueryOptions>) => {
    return runNestableQuery({ queryOptions });
  }) as QetlRunQuery;
}
