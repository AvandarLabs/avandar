import { makePrincipalKeyFromWorkspaceSession } from "$/models/relations/RelationCacheKey/RelationCacheKey";
import { RelationRef } from "$/models/relations/RelationRef/RelationRef";
import { MAX_ADDRESS_COLUMNS } from "$/utils/geocoding/geocoding.constants";
import { WorkspaceRelationsDeniedError } from "@/clients/qetl/assertWorkspaceRelations/WorkspaceRelationsDeniedError";
import {
  LocationReadScope,
  LocationReadScopeError,
} from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { assertWorkspaceAuthorizationCurrent } from "@/clients/qetl/QueryMediator/queryScopeGuards";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetDuckDbLease } from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";
import type { LocationReadScopeTicket } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import type {
  CollectAddressChainsOptions,
  QetlRunnerOptions,
  WorkspaceRunnerAuthorization,
} from "@/clients/qetl/QueryMediator/QueryMediator.types";

/** Syntactically validated options for address chain collection. */
export type ValidatedCollectAddressChainsOptions = Readonly<{
  datasetId: Dataset.Id;
  addressColumnOriginalNames: readonly string[];
  countryName: string;
  onlyMissing: boolean;
  limit: number | undefined;
}>;

function _assertActiveAuthenticatedUser(
  auth: WorkspaceRunnerAuthorization,
): void {
  assertWorkspaceAuthorizationCurrent(auth);
  const authenticatedUserId = LocationReadScope.getAuthenticatedUserId();
  if (authenticatedUserId === undefined) {
    throw new LocationReadScopeError("not-authenticated");
  }
  if (authenticatedUserId !== auth.userId) {
    throw new LocationReadScopeError("owner-mismatch");
  }
}

function _assertMatchingPrincipalKey(
  options: Readonly<{
    runnerOptions: Readonly<QetlRunnerOptions>;
    auth: WorkspaceRunnerAuthorization;
  }>,
): void {
  const { runnerOptions, auth } = options;
  if (
    !RelationRef.isUuid(auth.workspaceId) ||
    !RelationRef.isUuid(auth.userId)
  ) {
    throw new LocationReadScopeError("missing-identity");
  }
  const expectedPrincipalKey = makePrincipalKeyFromWorkspaceSession({
    workspaceId: auth.workspaceId,
    userId: auth.userId,
  });
  if (runnerOptions.principalKey !== expectedPrincipalKey) {
    throw new Error(
      "Address chain collection principal does not match workspace " +
        "authorization",
    );
  }
}

function _assertWorkspaceCollectorPolicy(
  runnerOptions: Readonly<QetlRunnerOptions>,
): WorkspaceRunnerAuthorization {
  if (
    runnerOptions.duckDbReadMode === "public" ||
    runnerOptions.publicSnapshotDuckDbOwner !== undefined
  ) {
    throw new Error(
      "Address chain collection is not allowed in public query sessions",
    );
  }
  if (
    runnerOptions.datasetColumnSource !== undefined &&
    runnerOptions.datasetColumnSource !== "catalog"
  ) {
    throw new Error(
      "Address chain collection requires catalog-backed dataset columns",
    );
  }
  const auth = runnerOptions.workspaceAuthorization;
  if (auth === undefined) {
    throw new Error(
      "Address chain collection requires verified workspace authorization",
    );
  }
  if (typeof runnerOptions.assertQueryDependencies !== "function") {
    throw new Error(
      "Address chain collection requires verified workspace dependency " +
        "authorization",
    );
  }
  _assertMatchingPrincipalKey({ runnerOptions, auth });
  _assertActiveAuthenticatedUser(auth);
  return auth;
}

async function _assertAuthorizedCollectorDataset(
  options: Readonly<{
    runnerOptions: Readonly<QetlRunnerOptions>;
    auth: WorkspaceRunnerAuthorization;
    datasetId: Dataset.Id;
  }>,
): Promise<void> {
  const { runnerOptions, auth, datasetId } = options;
  _assertMatchingPrincipalKey({ runnerOptions, auth });
  _assertActiveAuthenticatedUser(auth);
  const assertDeps = runnerOptions.assertQueryDependencies;
  if (typeof assertDeps !== "function") {
    throw new Error(
      "Address chain collection requires verified workspace dependency " +
        "authorization",
    );
  }
  const authorizedIds = await assertDeps([datasetId]);
  _assertMatchingPrincipalKey({ runnerOptions, auth });
  _assertActiveAuthenticatedUser(auth);
  if (!authorizedIds.includes(datasetId)) {
    LocationReadScope.revoke(datasetId);
    throw new WorkspaceRelationsDeniedError({
      workspaceId: auth.workspaceId,
      deniedDatasetIds: [datasetId],
    });
  }
}

function _assertDistinctAddressNames(
  addressColumnOriginalNames: readonly string[],
): string[] {
  if (
    !Array.isArray(addressColumnOriginalNames) ||
    addressColumnOriginalNames.length === 0 ||
    addressColumnOriginalNames.length > MAX_ADDRESS_COLUMNS
  ) {
    throw new Error(
      "Address chain collection requires between 1 and 6 distinct address " +
        "columns",
    );
  }
  const seenNames = new Set<string>();
  const allValid = addressColumnOriginalNames.every((columnName) => {
    if (
      typeof columnName !== "string" ||
      columnName.length === 0 ||
      seenNames.has(columnName)
    ) {
      return false;
    }
    seenNames.add(columnName);
    return true;
  });
  if (!allValid) {
    throw new Error(
      "Address chain collection requires between 1 and 6 distinct address " +
        "columns",
    );
  }
  return [...addressColumnOriginalNames];
}

function _assertValidCollectOptions(
  collectOptions: Readonly<CollectAddressChainsOptions>,
): ValidatedCollectAddressChainsOptions {
  const { limit } = collectOptions;
  const addressColumnOriginalNames = _assertDistinctAddressNames(
    collectOptions.addressColumnOriginalNames,
  );
  if (
    limit !== undefined &&
    (typeof limit !== "number" || !Number.isSafeInteger(limit) || limit < 0)
  ) {
    throw new Error(
      "Address chain collection limit must be a non-negative integer",
    );
  }
  return {
    datasetId: collectOptions.datasetId,
    addressColumnOriginalNames,
    countryName: collectOptions.countryName,
    onlyMissing: collectOptions.onlyMissing,
    limit,
  };
}

function _assertCurrentPrincipalAndScope(
  options: Readonly<{
    runnerOptions: Readonly<QetlRunnerOptions>;
    auth: WorkspaceRunnerAuthorization;
    ticket: Readonly<LocationReadScopeTicket>;
  }>,
): void {
  const { runnerOptions, auth, ticket } = options;
  _assertMatchingPrincipalKey({ runnerOptions, auth });
  _assertActiveAuthenticatedUser(auth);
  LocationReadScope.assertCurrent(ticket);
}

function _assertLeaseCoversDataset(
  options: Readonly<{
    datasetDuckDbLease: DatasetDuckDbLease;
    datasetId: Dataset.Id;
  }>,
): void {
  const { datasetDuckDbLease, datasetId } = options;
  if (
    datasetDuckDbLease === undefined ||
    datasetDuckDbLease === null ||
    !(datasetDuckDbLease.datasetIds instanceof Set) ||
    !datasetDuckDbLease.datasetIds.has(datasetId)
  ) {
    throw new Error("DuckDB operation received an insufficient dataset lease");
  }
}

/**
 * Checks options and workspace authorization for collectAddressChains.
 * readValidatedCollectorCatalog uses the same principal and scope checks
 * when it reads the location catalog.
 */
export const CollectAddressChainsPolicyHelpers = {
  /**
   * Verifies that `runnerOptions` represents an active, verified workspace
   * session with catalog-backed columns and workspace dependency authorization,
   * rejecting public, stored, unverified, or foreign mediators.
   */
  assertWorkspaceCollectorPolicy: _assertWorkspaceCollectorPolicy,
  /**
   * Verifies that `datasetId` belongs to the mediator's authorized workspace
   * through `runnerOptions.assertQueryDependencies` and rechecks session scope.
   */
  assertAuthorizedCollectorDataset: _assertAuthorizedCollectorDataset,
  /**
   * Validates that `collectOptions` specifies 1 to 6 distinct non-empty stored
   * address column names and an optional non-negative integer limit.
   */
  assertValidCollectOptions: _assertValidCollectOptions,
  /**
   * Rechecks principal binding, active authenticated user, workspace policy,
   * and dataset ticket currentness across async boundaries and before return.
   */
  assertCurrentPrincipalAndScope: _assertCurrentPrincipalAndScope,
  /** Verifies that the DuckDB lease covers the dataset being collected. */
  assertLeaseCoversDataset: _assertLeaseCoversDataset,
};
