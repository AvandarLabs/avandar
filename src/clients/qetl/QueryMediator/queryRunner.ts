import { DatasetDuckDbCoordinator } from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";
import { DuckDbClient } from "@/clients/DuckDbClient/DuckDbClient";
import { loadConceptRelations } from "@/clients/qetl/QueryMediator/conceptRelation/loadConceptRelations";
import {
  getCoordinatedLeaseIds,
  prepareAuthorizedQueryPlan,
} from "@/clients/qetl/QueryMediator/queryRunnerPlanning";
import { loadQueryRelations } from "@/clients/qetl/QueryMediator/queryRunnerRelationLoading";
import {
  assertDependencyTicketsCurrent,
  assertLocationSnapshotsCurrent,
  assertQueryScopeCurrent,
  createScopeLinkedQuerySignal,
  isSnapshotObsoleteErrorRetired,
  LocationSnapshotObsoleteError,
  retireObsoleteDatasetsUnderLease,
  runWithLeasedScopeGuard,
} from "@/clients/qetl/QueryMediator/queryScopeGuards";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { QueryResult } from "$/models/queries/QueryResult/QueryResult";
import type { DatasetDuckDbLease } from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";
import type { UnknownRow } from "@/clients/DuckDbClient/DuckDbClient";
import type { LocationReadScopeTicket } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import type { ConceptRelationPlan } from "@/clients/qetl/QueryMediator/conceptRelation/conceptRelation.types";
import type { DatasetLocationSnapshotProofs } from "@/clients/qetl/QueryMediator/datasetLocations/loadDatasetLocations/loadDatasetLocations";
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

type LeasedQueryContext = Readonly<{
  runnerOptions: QetlRunnerOptions;
  queryOptions: RunLeasedQueryOptions;
  runQuery: QetlRunQuery;
}>;

type SnapshotProofMap = Readonly<Record<string, DatasetLocationSnapshotProofs>>;

async function _executeScopedFinalSql<RowObject extends UnknownObject>(
  options: Readonly<{
    runnerOptions: QetlRunnerOptions;
    queryOptions: RunLeasedQueryOptions;
    scopeGuard: QueryScopeGuardOptions;
    snapshotProofsByDatasetId: SnapshotProofMap;
  }>,
): Promise<Blob | QueryResult.T<RowObject>> {
  const { runnerOptions, queryOptions, scopeGuard, snapshotProofsByDatasetId } =
    options;
  const { signal, cleanup } = createScopeLinkedQuerySignal({
    ...scopeGuard,
    signal: queryOptions.signal,
  });
  try {
    return await runWithLeasedScopeGuard({
      ...scopeGuard,
      datasetIds: queryOptions.queryDependencies,
      datasetDuckDbLease: queryOptions.datasetDuckDbLease,
      snapshotProofsByDatasetId,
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

async function _runLeasedQueryAttempt<RowObject extends UnknownObject>(
  options: LeasedQueryContext &
    Readonly<{ scopeGuard: QueryScopeGuardOptions }>,
): Promise<Blob | QueryResult.T<RowObject>> {
  const { runnerOptions, queryOptions, scopeGuard } = options;
  const snapshotProofsByDatasetId = await loadQueryRelations(options);
  // Strictly after the datasets: a concept's view reads their `ava_rows_`
  // views, and DuckDB binds a view's sources when it is defined.
  await runWithLeasedScopeGuard({
    ...scopeGuard,
    datasetIds: queryOptions.queryDependencies,
    datasetDuckDbLease: queryOptions.datasetDuckDbLease,
    snapshotProofsByDatasetId,
    operation: () => {
      return loadConceptRelations({
        conceptRelations: queryOptions.conceptRelations,
        datasetDuckDbLease: queryOptions.datasetDuckDbLease,
      });
    },
  });
  const result = await _executeScopedFinalSql<RowObject>({
    runnerOptions,
    queryOptions,
    scopeGuard,
    snapshotProofsByDatasetId,
  });
  queryOptions.onLocationSourcesRead?.(() => {
    assertQueryScopeCurrent(scopeGuard);
    assertLocationSnapshotsCurrent(snapshotProofsByDatasetId);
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
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      return await _runLeasedQueryAttempt<RowObject>({
        ...options,
        scopeGuard,
      });
    } catch (error: unknown) {
      if (!(error instanceof LocationSnapshotObsoleteError)) {
        throw error;
      }
      if (!isSnapshotObsoleteErrorRetired(error)) {
        await retireObsoleteDatasetsUnderLease({
          ...scopeGuard,
          datasetIds: queryOptions.queryDependencies,
          obsoleteSnapshotDatasetIds: error.datasetIds,
          datasetDuckDbLease: queryOptions.datasetDuckDbLease,
        });
      }
      assertQueryScopeCurrent(scopeGuard);
      queryOptions.signal?.throwIfAborted();
      if (attempt > 0) {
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

async function _runQuery<RowObject extends UnknownObject = UnknownRow>(
  options: Readonly<{
    runnerOptions: QetlRunnerOptions;
    queryOptions: RunQetlQueryOptions;
    runQuery: QetlRunQuery;
  }>,
): Promise<Blob | QueryResult.T<RowObject>> {
  const { queryOptions, runnerOptions, runQuery } = options;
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
    datasetIds,
    runnerOptions,
    runQuery,
    queryOptions,
    queryDependencies,
    conceptRelations,
    locationReadScopeTicketsByDatasetId,
  });
}

type RunCoordinatedLeasedQueryOptions = {
  datasetIds: readonly string[];
  runnerOptions: QetlRunnerOptions;
  runQuery: QetlRunQuery;
  queryOptions: RunQetlQueryOptions;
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
        runnerOptions: options.runnerOptions,
        runQuery: options.runQuery,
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

/** Builds the `runQuery` a Qetl client exposes from its runner policy. */
export function createQetlQueryRunner(
  runnerOptions: Readonly<QetlRunnerOptions>,
): QetlRunQuery {
  const runQuery = (
    queryOptions: Readonly<RunQetlQueryOptions>,
  ): Promise<Blob | QueryResult.T<UnknownRow>> => {
    // The assertion belongs to this execution, including nested acquisitions.
    const runNestedQuery = (nestedOptions: Readonly<RunQetlQueryOptions>) => {
      return runQuery({
        ...nestedOptions,
        isNestedQuery: true,
        derivedDatasetId:
          queryOptions.derivedDatasetId ?? nestedOptions.derivedDatasetId,
        ...(queryOptions.requireCompleteLocationSources
          ? {
              requireCompleteLocationSources: true,
              onLocationSourcesRead: queryOptions.onLocationSourcesRead,
            }
          : {}),
        ...(queryOptions.assertQueryRelations
          ? { assertQueryRelations: queryOptions.assertQueryRelations }
          : {}),
      });
    };
    return _runQuery({
      runnerOptions,
      queryOptions,
      runQuery: runNestedQuery as QetlRunQuery,
    });
  };
  return runQuery as QetlRunQuery;
}
