import { getConceptSpineTableNameFromRef } from "@/clients/qetl/QueryMediator/conceptRelation/loadConceptSpine/loadConceptSpine";
import { expandRelationRefs } from "@/clients/qetl/QueryMediator/expandRelationRefs/expandRelationRefs";
import {
  assertDependencyTicketsCurrent,
  assertWorkspaceAuthorizationCurrent,
  captureDependencyTickets,
} from "@/clients/qetl/QueryMediator/queryScopeGuards";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { ConceptRelationPlan } from "@/clients/qetl/QueryMediator/conceptRelation/conceptRelation.types";
import type {
  QetlRunnerOptions,
  RunQetlQueryOptions,
} from "@/clients/qetl/QueryMediator/QueryMediator.types";

/** The datasets a query loads, and the scope tickets guarding them. */
type ExpandedQueryScope = {
  queryDependencies: Dataset.Id[];
  locationReadScopeTicketsByDatasetId: ReturnType<typeof _captureRunnerTickets>;
};

/** What one query may read, as authorized before it takes a lease. */
type AuthorizedQueryPlan = ExpandedQueryScope & {
  conceptRelations: ConceptRelationPlan[];
};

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

function _captureRunnerTickets(
  options: Readonly<{
    runnerOptions: QetlRunnerOptions;
    datasetIds: readonly Dataset.Id[];
  }>,
) {
  return captureDependencyTickets({
    workspaceAuthorization: options.runnerOptions.workspaceAuthorization,
    datasetColumnSource: options.runnerOptions.datasetColumnSource,
    queryDependencies: options.datasetIds,
  });
}

/**
 * Adds the datasets a query's concepts contribute from, authorizes them, and
 * joins their scope tickets to the ones captured for the named datasets.
 */
async function _expandQueryScope(
  options: Readonly<{
    runnerOptions: QetlRunnerOptions;
    namedDatasetIds: readonly Dataset.Id[];
    namedTickets: ReturnType<typeof _captureRunnerTickets>;
    conceptRelations: readonly ConceptRelationPlan[];
  }>,
): Promise<ExpandedQueryScope> {
  const { runnerOptions, namedDatasetIds, namedTickets, conceptRelations } =
    options;
  const queryDependencies = _getExpandedQueryDependencies({
    datasetIds: namedDatasetIds,
    conceptRelations,
  });
  const expandedOnlyIds = await _validateExpandedDependencies({
    runnerOptions,
    namedDatasetIds,
    queryDependencies,
  });
  assertDependencyTicketsCurrent(namedTickets);
  const expandedTickets = _captureRunnerTickets({
    runnerOptions,
    datasetIds: expandedOnlyIds,
  });
  const locationReadScopeTicketsByDatasetId =
    namedTickets === undefined && expandedTickets === undefined
      ? undefined
      : { ...namedTickets, ...expandedTickets };
  return { queryDependencies, locationReadScopeTicketsByDatasetId };
}

/**
 * Captures scope tickets and authorizes every dataset one query reads,
 * including the ones its concepts contribute from.
 */
export async function prepareAuthorizedQueryPlan(
  options: Readonly<{
    runnerOptions: QetlRunnerOptions;
    queryOptions: RunQetlQueryOptions;
  }>,
): Promise<AuthorizedQueryPlan> {
  const { runnerOptions, queryOptions } = options;
  const auth = runnerOptions.workspaceAuthorization;
  queryOptions.signal?.throwIfAborted();
  assertWorkspaceAuthorizationCurrent(auth);
  const namedDatasetIds = await runnerOptions.getQueryDependencies(
    queryOptions.rawSql,
  );
  // Capture tickets for direct dependencies immediately so a revocation during
  // concept planning cannot be masked by capturing at a post-revocation epoch.
  const namedTickets = _captureRunnerTickets({
    runnerOptions,
    datasetIds: namedDatasetIds,
  });
  const conceptRelations = await _getConceptRelationPlans(options);
  assertWorkspaceAuthorizationCurrent(auth);
  assertDependencyTicketsCurrent(namedTickets);
  await queryOptions.assertQueryRelations?.({
    conceptRelations,
    namedDatasetIds,
    rawSql: queryOptions.rawSql,
    isNested: queryOptions.isNestedQuery === true,
    derivedDatasetId: queryOptions.derivedDatasetId,
  });
  // Recheck before any expanded ticket is captured or used.
  assertWorkspaceAuthorizationCurrent(auth);
  assertDependencyTicketsCurrent(namedTickets);
  const { queryDependencies, locationReadScopeTicketsByDatasetId } =
    await _expandQueryScope({
      runnerOptions,
      namedDatasetIds,
      namedTickets,
      conceptRelations,
    });
  return {
    conceptRelations,
    locationReadScopeTicketsByDatasetId,
    queryDependencies,
  };
}

/** The dataset and concept names the query's DuckDB lease must cover. */
export async function getCoordinatedLeaseIds(
  options: Readonly<{
    runnerOptions: QetlRunnerOptions;
    queryOptions: RunQetlQueryOptions;
    queryDependencies: readonly Dataset.Id[];
    conceptRelations: readonly ConceptRelationPlan[];
  }>,
): Promise<string[]> {
  const { runnerOptions, queryOptions, queryDependencies, conceptRelations } =
    options;
  const leaseDatasetIds = queryOptions.datasetDuckDbLease
    ? queryDependencies
    : ((await runnerOptions.getDuckDbLeaseDatasetIds?.(queryDependencies)) ??
      queryDependencies);
  const rebuildsVirtualDatasets =
    queryOptions.assertQueryRelations !== undefined ||
    queryOptions.requireCompleteLocationSources === true;
  // Nested virtual queries reuse this lease and may name any workspace concept.
  const nestedConceptIds =
    rebuildsVirtualDatasets && !queryOptions.datasetDuckDbLease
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
