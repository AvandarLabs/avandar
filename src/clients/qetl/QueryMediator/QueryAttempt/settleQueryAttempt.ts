/**
 * How one run of a query ends: a successful run stores its new virtual rows, and
 * an obsolete one drops the virtual views it loaded.
 */

import { LocationReadScopeError } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { isLocationAuthDeniedError } from "@/clients/qetl/QueryMediator/CatalogReads/LocationSnapshots/LocationSnapshots";
import {
  assertQueryScopeCurrent,
  assertReadSnapshotsCurrent,
  isSnapshotObsoleteErrorRetired,
  LocationSnapshotObsoleteError,
  retireObsoleteDatasetsUnderLease,
  runWithLeasedScopeGuard,
} from "@/clients/qetl/QueryMediator/queryScopeGuards";
import { writeStoredRelationBytes } from "@/clients/qetl/QueryMediator/relationLoading/storageRelationCacheOps";
import { Logger } from "@/utils/Logger";
import type { QueryAttempt } from "@/clients/qetl/QueryMediator/QueryAttempt/QueryAttempt";
import type {
  QetlRunnerOptions,
  RunLeasedQueryOptions,
} from "@/clients/qetl/QueryMediator/QueryMediator.types";
import type {
  QueryScopeGuardOptions,
  RetireObsoleteDatasetsOptions,
  ScopedLocationRead,
} from "@/clients/qetl/QueryMediator/queryScopeGuards";
import type { ILogger } from "@avandar/logger";

/** The scope and reads one attempt must still match before it commits. */
export type QueryAttemptGuard = RetireObsoleteDatasetsOptions &
  ScopedLocationRead;

const _relationLogger: ILogger = Logger.appendName("QetlRelations");

function _assertReadsCurrent(guard: QueryAttemptGuard): void {
  assertQueryScopeCurrent(guard);
  assertReadSnapshotsCurrent(guard);
}

/**
 * Stores the saved queries' rows a successful query and its nested queries
 * produced, then hands the caller its source check. They are stored in one
 * transaction that checks the same reads, so a change or an abort while storing
 * keeps every prior row and fails the attempt.
 */
export async function commitQueryAttempt(
  options: Readonly<{
    attempt: QueryAttempt;
    guard: QueryAttemptGuard;
    queryOptions: RunLeasedQueryOptions;
    runnerOptions: QetlRunnerOptions;
  }>,
): Promise<void> {
  const { attempt, guard, queryOptions, runnerOptions } = options;
  const assertCurrent = () => {
    queryOptions.signal?.throwIfAborted();
    _assertReadsCurrent(guard);
  };
  await runWithLeasedScopeGuard({
    ...guard,
    operation: async () => {
      assertCurrent();
      await writeStoredRelationBytes({
        assertCurrent,
        logger: _relationLogger,
        principalKey: runnerOptions.principalKey,
        relationCache: runnerOptions.relationCache,
        relationsToStore: attempt.pendingWrites,
      });
      assertCurrent();
    },
  });
  queryOptions.onLocationSourcesRead?.(() => {
    _assertReadsCurrent(guard);
  });
}

/** Whether a failure means the rows an attempt read may no longer be used. */
function _isObsoleteReadError(error: unknown): boolean {
  return (
    error instanceof LocationSnapshotObsoleteError ||
    error instanceof LocationReadScopeError ||
    isLocationAuthDeniedError(error)
  );
}

/**
 * After a failure that makes an attempt's rows obsolete, drops its virtual
 * views, which were built from them, and any located dataset not dropped
 * already. Other failures keep every view, since its rows are still current.
 */
export async function retireObsoleteAttempt(
  options: Readonly<{
    attempt: QueryAttempt;
    error: unknown;
    queryOptions: RunLeasedQueryOptions;
    scopeGuard: QueryScopeGuardOptions;
  }>,
): Promise<void> {
  const { attempt, error, queryOptions, scopeGuard } = options;
  const { datasetDuckDbLease, queryDependencies } = queryOptions;
  if (!_isObsoleteReadError(error)) {
    return;
  }
  await retireObsoleteDatasetsUnderLease({
    datasetIds: [],
    obsoleteSnapshotDatasetIds: [...attempt.provisionalDatasetIds],
    datasetDuckDbLease,
  });
  if (
    error instanceof LocationSnapshotObsoleteError &&
    !isSnapshotObsoleteErrorRetired(error)
  ) {
    await retireObsoleteDatasetsUnderLease({
      ...scopeGuard,
      datasetIds: queryDependencies,
      obsoleteSnapshotDatasetIds: error.datasetIds,
      datasetDuckDbLease,
    });
  }
}
