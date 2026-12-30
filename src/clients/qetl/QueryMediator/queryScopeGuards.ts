/**
 * Mid-flight scope assertions, lease-scoped retirement of obsolete dataset
 * views, and scope-linked query cancellation signals shared by `queryRunner`,
 * `queryRunnerRelationLoading`, and `loadRelationBytes`.
 */

import { promiseMapSequential } from "@avandar/utils";
import { DatasetDuckDbCoordinator } from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";
import { DuckDbClient } from "@/clients/DuckDbClient/DuckDbClient";
import {
  LocationReadScope,
  LocationReadScopeError,
} from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { isLocationAuthDeniedError } from "@/clients/qetl/QueryMediator/CatalogReads/LocationSnapshots/LocationSnapshots";
import {
  assertLocationSnapshotsCurrent,
  getObsoleteSnapshotDatasetIds,
  LocationSnapshotObsoleteError,
  markSnapshotObsoleteErrorRetired,
} from "@/clients/qetl/QueryMediator/locationSnapshotObsolete";
import { QueryableRelationColumns } from "@/clients/qetl/QueryMediator/QueryableRelationColumns/QueryableRelationColumns";
import { Logger } from "@/utils/Logger";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetDuckDbLease } from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";
import type { LocationReadScopeTicket } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import type { DatasetLocationSnapshotProofs } from "@/clients/qetl/QueryMediator/datasetLocations/loadDatasetLocations/loadDatasetLocations";
import type { WorkspaceRunnerAuthorization } from "@/clients/qetl/QueryMediator/QueryMediator.types";

export {
  assertLocationSnapshotsCurrent,
  getObsoleteSnapshotDatasetIds,
  isSnapshotObsoleteErrorRetired,
  LocationSnapshotObsoleteError,
  markSnapshotObsoleteErrorRetired,
} from "@/clients/qetl/QueryMediator/locationSnapshotObsolete";

/** Inputs for checking active workspace auth and dependency tickets. */
export type QueryScopeGuardOptions = Readonly<{
  workspaceAuthorization?: WorkspaceRunnerAuthorization;
  ticketsByDatasetId?: Readonly<Record<string, LocationReadScopeTicket>>;
}>;

/** Inputs for retiring obsolete dataset views under an already-held lease. */
export type RetireObsoleteDatasetsOptions = QueryScopeGuardOptions &
  Readonly<{
    datasetIds: readonly Dataset.Id[];
    uncommittedDatasetIds?: readonly Dataset.Id[];
    obsoleteSnapshotDatasetIds?: readonly Dataset.Id[];
    datasetDuckDbLease: DatasetDuckDbLease;
  }>;

/**
 * Inputs for running one async step under an active leased scope guard.
 *
 * Passed by `queryRunner` and `queryRunnerRelationLoading` to retire obsolete
 * dataset views under the held lease if scope or snapshots change before
 * completion or on rejection.
 */
export type RunWithLeasedScopeGuardOptions<Result> =
  RetireObsoleteDatasetsOptions &
    Readonly<{
      operation: () => Promise<Result>;
      snapshotProofsByDatasetId?: Readonly<
        Record<string, DatasetLocationSnapshotProofs>
      >;
    }>;

/** Inputs for linking final DuckDB SQL cancellation to scope revocations. */
export type ScopeLinkedSignalOptions = QueryScopeGuardOptions &
  Readonly<{ signal?: AbortSignal }>;

/**
 * Throws `LocationReadScopeError` when `workspaceAuthorization` no longer
 * matches the active authenticated user, session generation, or workspace
 * epoch.
 */
export function assertWorkspaceAuthorizationCurrent(
  workspaceAuthorization: WorkspaceRunnerAuthorization | undefined,
): void {
  if (workspaceAuthorization === undefined) {
    return;
  }
  if (LocationReadScope.isSignedOut()) {
    throw new LocationReadScopeError("not-authenticated");
  }
  const currentUserId = LocationReadScope.getAuthenticatedUserId();
  if (
    currentUserId !== undefined &&
    currentUserId !== workspaceAuthorization.userId
  ) {
    throw new LocationReadScopeError("owner-mismatch");
  }
  if (
    LocationReadScope.getSessionGeneration() !==
    workspaceAuthorization.sessionGeneration
  ) {
    throw new LocationReadScopeError("session-generation-mismatch");
  }
  if (
    LocationReadScope.getWorkspaceEpoch(workspaceAuthorization.workspaceId) !==
    workspaceAuthorization.workspaceEpoch
  ) {
    throw new LocationReadScopeError("workspace-epoch-mismatch");
  }
}

/** Throws `LocationReadScopeError` if any ticket is no longer current. */
export function assertDependencyTicketsCurrent(
  tickets: Readonly<Record<string, LocationReadScopeTicket>> | undefined,
): void {
  if (tickets === undefined) {
    return;
  }
  Object.values(tickets).forEach((ticket) => {
    LocationReadScope.assertCurrent(ticket);
  });
}

/**
 * Captures per-dataset location read scope tickets for a workspace runner
 * session, or returns `undefined` for `stored` or non-workspace sessions.
 */
export function captureDependencyTickets(
  options: Readonly<{
    workspaceAuthorization?: WorkspaceRunnerAuthorization;
    datasetColumnSource?: "catalog" | "stored";
    queryDependencies: readonly Dataset.Id[];
  }>,
): Readonly<Record<string, LocationReadScopeTicket>> | undefined {
  const { workspaceAuthorization: auth, datasetColumnSource } = options;
  if (auth === undefined || datasetColumnSource === "stored") {
    return undefined;
  }
  assertWorkspaceAuthorizationCurrent(auth);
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

/** Asserts that workspace auth and every dependency ticket are current. */
export function assertQueryScopeCurrent(options: QueryScopeGuardOptions): void {
  assertWorkspaceAuthorizationCurrent(options.workspaceAuthorization);
  assertDependencyTicketsCurrent(options.ticketsByDatasetId);
}

/**
 * Returns the `LocationReadScopeError` if workspace authorization or any
 * dependency ticket has become obsolete, or `undefined` while still current.
 */
export function getQueryScopeErrorIfObsolete(
  options: QueryScopeGuardOptions,
): LocationReadScopeError | undefined {
  try {
    assertQueryScopeCurrent(options);
    return undefined;
  } catch (error: unknown) {
    if (error instanceof LocationReadScopeError) {
      return error;
    }
    throw error;
  }
}

function _isWorkspaceAuthObsolete(
  workspaceAuthorization: WorkspaceRunnerAuthorization | undefined,
): boolean {
  return getQueryScopeErrorIfObsolete({ workspaceAuthorization }) !== undefined;
}

function _selectObsoleteDatasetIds(
  options: RetireObsoleteDatasetsOptions,
): Dataset.Id[] {
  const isWorkspaceObsolete = _isWorkspaceAuthObsolete(
    options.workspaceAuthorization,
  );
  const obsoleteIds = new Set<Dataset.Id>();
  options.datasetIds.forEach((datasetId) => {
    const ticket = options.ticketsByDatasetId?.[datasetId];
    if (
      isWorkspaceObsolete ||
      (ticket !== undefined && !LocationReadScope.isCurrent(ticket))
    ) {
      obsoleteIds.add(datasetId);
    }
  });
  Object.values(options.ticketsByDatasetId ?? {}).forEach((ticket) => {
    if (
      options.datasetDuckDbLease.datasetIds.has(ticket.datasetId) &&
      (isWorkspaceObsolete || !LocationReadScope.isCurrent(ticket))
    ) {
      obsoleteIds.add(ticket.datasetId);
    }
  });
  options.uncommittedDatasetIds?.forEach((datasetId) => {
    obsoleteIds.add(datasetId);
  });
  options.obsoleteSnapshotDatasetIds?.forEach((datasetId) => {
    if (options.datasetDuckDbLease.datasetIds.has(datasetId)) {
      obsoleteIds.add(datasetId);
    }
  });
  if (isWorkspaceObsolete) {
    LocationReadScope.getTrackedJoinedDatasetIds().forEach((datasetId) => {
      if (options.datasetDuckDbLease.datasetIds.has(datasetId)) {
        obsoleteIds.add(datasetId);
      }
    });
  }
  return Array.from(obsoleteIds);
}

function _summarizeDropError(
  error: unknown,
): Readonly<{ errorName: string; errorCode?: string }> {
  if (!(error instanceof Error)) {
    return { errorName: typeof error };
  }
  const errorCode =
    "code" in error && typeof error.code === "string" ? error.code : undefined;
  return errorCode === undefined
    ? { errorName: error.name }
    : { errorName: error.name, errorCode };
}

async function _retireSingleObsoleteDataset(
  options: Readonly<{
    datasetId: Dataset.Id;
    datasetDuckDbLease: DatasetDuckDbLease;
  }>,
): Promise<void> {
  const { datasetId, datasetDuckDbLease } = options;
  if (DatasetDuckDbCoordinator.hasActivePublicSnapshotOwner(datasetId)) {
    return;
  }
  QueryableRelationColumns.markReloadRequired(datasetId);
  DatasetDuckDbCoordinator.markDatasetDuckDbTableInvalid(datasetId);
  try {
    await DuckDbClient.dropTableViewAndFile({
      tableOrViewName: datasetId,
      datasetDuckDbLease,
    });
    LocationReadScope.untrackJoinedDataset(datasetId);
    if (!DatasetDuckDbCoordinator.hasActivePublicSnapshotOwner(datasetId)) {
      DatasetDuckDbCoordinator.clearPublicSnapshotDatasetOwner(datasetId);
    }
  } catch (error: unknown) {
    Logger.error("Failed to drop obsolete dataset view under lease", {
      datasetId,
      ..._summarizeDropError(error),
    });
  }
}

/**
 * Drops obsolete dataset views and lookups under the caller's existing DuckDB
 * lease while preserving active valid public snapshots and keeping reload
 * guards set until a fresh authorized load commits.
 */
export async function retireObsoleteDatasetsUnderLease(
  options: RetireObsoleteDatasetsOptions,
): Promise<void> {
  const targetDatasetIds = _selectObsoleteDatasetIds(options);
  await promiseMapSequential(targetDatasetIds, (datasetId) => {
    return _retireSingleObsoleteDataset({
      datasetId,
      datasetDuckDbLease: options.datasetDuckDbLease,
    });
  });
}

/**
 * Runs `options.operation`, rechecks scope before returning, and retires
 * obsolete views under the held lease when scope changed before completion or
 * when the operation rejects. Preserves `LocationAuthDeniedError` after view
 * retirement and throws `LocationReadScopeError` for other obsolete-scope
 * failures.
 *
 * Called by `queryRunner` and `queryRunnerRelationLoading` around async steps
 * that execute while a `DatasetDuckDbLease` is held.
 */
export async function runWithLeasedScopeGuard<Result>(
  options: RunWithLeasedScopeGuardOptions<Result>,
): Promise<Result> {
  try {
    const result = await options.operation();
    assertQueryScopeCurrent(options);
    assertLocationSnapshotsCurrent(options.snapshotProofsByDatasetId);
    return result;
  } catch (error: unknown) {
    const scopeError = getQueryScopeErrorIfObsolete(options);
    const obsoleteSnapshotDatasetIds = getObsoleteSnapshotDatasetIds(
      options.snapshotProofsByDatasetId,
    );
    if (scopeError !== undefined) {
      await retireObsoleteDatasetsUnderLease({
        ...options,
        obsoleteSnapshotDatasetIds,
      });
      throw isLocationAuthDeniedError(error) ? error : scopeError;
    }
    if (obsoleteSnapshotDatasetIds.length > 0) {
      await retireObsoleteDatasetsUnderLease({
        ...options,
        obsoleteSnapshotDatasetIds,
      });
      throw markSnapshotObsoleteErrorRetired(
        new LocationSnapshotObsoleteError(obsoleteSnapshotDatasetIds),
      );
    }
    throw error;
  }
}

function _linkCallerAbortSignal(
  options: Readonly<{
    callerSignal: AbortSignal | undefined;
    controller: AbortController;
  }>,
): () => void {
  const { callerSignal, controller } = options;
  if (callerSignal === undefined) {
    return () => {};
  }
  const onCallerAbort = () => {
    if (!controller.signal.aborted) {
      controller.abort(callerSignal.reason);
    }
  };
  if (callerSignal.aborted) {
    onCallerAbort();
    return () => {};
  }
  callerSignal.addEventListener("abort", onCallerAbort, { once: true });
  return () => {
    callerSignal.removeEventListener("abort", onCallerAbort);
  };
}

/**
 * Creates an `AbortSignal` that aborts immediately when either the caller's
 * signal fires or `LocationReadScope` invalidates the query's scope.
 */
export function createScopeLinkedQuerySignal(
  options: ScopeLinkedSignalOptions,
): Readonly<{ signal: AbortSignal | undefined; cleanup: () => void }> {
  const {
    signal: callerSignal,
    workspaceAuthorization,
    ticketsByDatasetId,
  } = options;
  if (
    workspaceAuthorization === undefined &&
    ticketsByDatasetId === undefined
  ) {
    return {
      signal: callerSignal,
      cleanup: () => {},
    };
  }
  const controller = new AbortController();
  const detachCallerSignal = _linkCallerAbortSignal({
    callerSignal,
    controller,
  });
  const abortIfObsolete = () => {
    const scopeError = getQueryScopeErrorIfObsolete({
      workspaceAuthorization,
      ticketsByDatasetId,
    });
    if (scopeError !== undefined && !controller.signal.aborted) {
      controller.abort(scopeError);
    }
  };
  const unsubscribeScope = LocationReadScope.subscribe(abortIfObsolete);
  abortIfObsolete();
  return {
    signal: controller.signal,
    cleanup: () => {
      unsubscribeScope();
      detachCallerSignal();
    },
  };
}
