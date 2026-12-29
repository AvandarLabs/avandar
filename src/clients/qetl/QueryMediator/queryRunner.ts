import { DatasetDuckDbCoordinator } from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";
import { DuckDbClient } from "@/clients/DuckDbClient/DuckDbClient";
import {
  LocationReadScope,
  LocationReadScopeError,
} from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { loadConceptRelations } from "@/clients/qetl/QueryMediator/conceptRelation/loadConceptRelations";
import { getConceptSpineTableNameFromRef } from "@/clients/qetl/QueryMediator/conceptRelation/loadConceptSpine/loadConceptSpine";
import { expandRelationRefs } from "@/clients/qetl/QueryMediator/expandRelationRefs/expandRelationRefs";
import { loadQueryRelations } from "@/clients/qetl/QueryMediator/queryRunnerRelationLoading";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { QueryResult } from "$/models/queries/QueryResult/QueryResult";
import type { DatasetDuckDbLease } from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";
import type { UnknownRow } from "@/clients/DuckDbClient/DuckDbClient";
import type { LocationReadScopeTicket } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import type { ConceptRelationPlan } from "@/clients/qetl/QueryMediator/conceptRelation/conceptRelation.types";
import type {
  QetlRunnerOptions,
  QetlRunQuery,
  RunLeasedQueryOptions,
  RunQetlQueryOptions,
} from "@/clients/qetl/QueryMediator/QueryMediator.types";
import type { UnknownObject } from "@avandar/utils";

function _assertWorkspaceAuthorizationCurrent(
  runnerOptions: Readonly<QetlRunnerOptions>,
): void {
  const auth = runnerOptions.workspaceAuthorization;
  if (auth === undefined) {
    return;
  }
  if (LocationReadScope.isSignedOut()) {
    throw new LocationReadScopeError("not-authenticated");
  }
  const currentUserId = LocationReadScope.getAuthenticatedUserId();
  if (currentUserId !== undefined && currentUserId !== auth.userId) {
    throw new LocationReadScopeError("owner-mismatch");
  }
  if (LocationReadScope.getSessionGeneration() !== auth.sessionGeneration) {
    throw new LocationReadScopeError("session-generation-mismatch");
  }
  if (
    LocationReadScope.getWorkspaceEpoch(auth.workspaceId) !==
    auth.workspaceEpoch
  ) {
    throw new LocationReadScopeError("workspace-epoch-mismatch");
  }
}

function _captureDependencyTickets(
  options: Readonly<{
    runnerOptions: QetlRunnerOptions;
    queryDependencies: readonly Dataset.Id[];
  }>,
): Readonly<Record<string, LocationReadScopeTicket>> | undefined {
  const auth = options.runnerOptions.workspaceAuthorization;
  if (
    auth === undefined ||
    options.runnerOptions.datasetColumnSource === "stored"
  ) {
    return undefined;
  }
  _assertWorkspaceAuthorizationCurrent(options.runnerOptions);
  return Object.fromEntries(
    options.queryDependencies.map((datasetId) => {
      return [
        datasetId,
        LocationReadScope.capture({
          userId: auth.userId,
          workspaceId: auth.workspaceId,
          datasetId,
        }),
      ];
    }),
  );
}

function _assertDependencyTicketsCurrent(
  tickets: Readonly<Record<string, LocationReadScopeTicket>> | undefined,
): void {
  if (tickets === undefined) {
    return;
  }
  Object.values(tickets).forEach((ticket) => {
    LocationReadScope.assertCurrent(ticket);
  });
}

async function _validateExpandedDependencies(
  options: Readonly<{
    runnerOptions: QetlRunnerOptions;
    namedDatasetIds: readonly Dataset.Id[];
    queryDependencies: readonly Dataset.Id[];
  }>,
): Promise<Dataset.Id[]> {
  const namedIdSet = new Set<string>(options.namedDatasetIds);
  const expandedOnlyIds = options.queryDependencies.filter((datasetId) => {
    return !namedIdSet.has(datasetId);
  });
  if (
    expandedOnlyIds.length > 0 &&
    options.runnerOptions.assertQueryDependencies !== undefined
  ) {
    await options.runnerOptions.assertQueryDependencies(expandedOnlyIds);
  }
  return expandedOnlyIds;
}

async function _runLeasedQuery<RowObject extends UnknownObject>(
  options: Readonly<{
    runnerOptions: QetlRunnerOptions;
    queryOptions: RunLeasedQueryOptions;
    runQuery: QetlRunQuery;
  }>,
): Promise<Blob | QueryResult.T<RowObject>> {
  const { runnerOptions, queryOptions } = options;
  _assertWorkspaceAuthorizationCurrent(runnerOptions);
  _assertDependencyTicketsCurrent(
    queryOptions.locationReadScopeTicketsByDatasetId,
  );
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
  _assertWorkspaceAuthorizationCurrent(runnerOptions);
  _assertDependencyTicketsCurrent(
    queryOptions.locationReadScopeTicketsByDatasetId,
  );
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
  };
}

async function _prepareAuthorizedQueryPlan(
  options: Readonly<{
    runnerOptions: QetlRunnerOptions;
    queryOptions: RunQetlQueryOptions;
  }>,
) {
  options.queryOptions.signal?.throwIfAborted();
  _assertWorkspaceAuthorizationCurrent(options.runnerOptions);
  const namedDatasetIds = await options.runnerOptions.getQueryDependencies(
    options.queryOptions.rawSql,
  );
  // Capture tickets for direct dependencies immediately so a revocation during
  // concept planning cannot be masked by capturing at a post-revocation epoch.
  const namedTickets = _captureDependencyTickets({
    runnerOptions: options.runnerOptions,
    queryDependencies: namedDatasetIds,
  });
  const conceptRelations = await _getConceptRelationPlans(options);
  _assertWorkspaceAuthorizationCurrent(options.runnerOptions);
  _assertDependencyTicketsCurrent(namedTickets);
  const queryDependencies = _getExpandedQueryDependencies({
    datasetIds: namedDatasetIds,
    conceptRelations,
  });
  const expandedOnlyIds = await _validateExpandedDependencies({
    runnerOptions: options.runnerOptions,
    namedDatasetIds,
    queryDependencies,
  });
  _assertDependencyTicketsCurrent(namedTickets);
  const expandedTickets = _captureDependencyTickets({
    runnerOptions: options.runnerOptions,
    queryDependencies: expandedOnlyIds,
  });
  const locationReadScopeTicketsByDatasetId =
    namedTickets === undefined && expandedTickets === undefined
      ? undefined
      : { ...namedTickets, ...expandedTickets };
  return {
    conceptRelations,
    locationReadScopeTicketsByDatasetId,
    queryDependencies,
  };
}

async function _runQuery<RowObject extends UnknownObject = UnknownRow>(
  options: Readonly<{
    runnerOptions: QetlRunnerOptions;
    queryOptions: RunQetlQueryOptions;
    runQuery: QetlRunQuery;
  }>,
): Promise<Blob | QueryResult.T<RowObject>> {
  const {
    conceptRelations,
    locationReadScopeTicketsByDatasetId,
    queryDependencies,
  } = await _prepareAuthorizedQueryPlan(options);
  const leaseDatasetIds = options.queryOptions.datasetDuckDbLease
    ? queryDependencies
    : ((await options.runnerOptions.getDuckDbLeaseDatasetIds?.(
        queryDependencies,
      )) ?? queryDependencies);
  _assertDependencyTicketsCurrent(locationReadScopeTicketsByDatasetId);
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
          locationReadScopeTicketsByDatasetId,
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
