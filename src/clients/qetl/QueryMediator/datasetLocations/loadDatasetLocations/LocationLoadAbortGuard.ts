import { getRefusedReadStatusFromError } from "@/clients/datasets/GeocodedAddressClient/LocationAuthDeniedError";
import { WorkspaceMembershipDeniedError } from "@/clients/qetl/assertWorkspaceMembership/WorkspaceMembershipDeniedError";
import { WorkspaceRelationsDeniedError } from "@/clients/qetl/assertWorkspaceRelations/WorkspaceRelationsDeniedError";
import {
  LocationReadScope,
  LocationReadScopeError,
} from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import type { LocationReadScopeTicket } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";

/** Dataset ticket entry tracked across a concurrent location load batch. */
export type LocationLoadTicketEntry = readonly [
  string,
  LocationReadScopeTicket,
];

/** Shared abort guard halting sibling loads on fatal or scope errors. */
export type BatchAbortGuard = Readonly<{
  recordFatalError: (error: unknown) => void;
  assertCurrent: () => void;
}>;

function _createBatchAbortGuard(
  ticketEntries: readonly LocationLoadTicketEntry[],
): BatchAbortGuard {
  let fatalError: unknown;
  return {
    recordFatalError: (error) => {
      if (fatalError === undefined) {
        fatalError = error;
      }
    },
    assertCurrent: () => {
      if (fatalError !== undefined) {
        throw fatalError;
      }
      ticketEntries.forEach(([, ticket]) => {
        LocationReadScope.assertCurrent(ticket);
      });
    },
  };
}

function _isFatalLocationError(error: unknown): boolean {
  return (
    error instanceof LocationReadScopeError ||
    error instanceof WorkspaceMembershipDeniedError ||
    error instanceof WorkspaceRelationsDeniedError ||
    getRefusedReadStatusFromError(error) !== undefined
  );
}

function _rethrowIfLocationLoadAborted(
  options: Readonly<{ error: unknown; batchGuard: BatchAbortGuard }>,
): void {
  const { error, batchGuard } = options;
  if (_isFatalLocationError(error)) {
    batchGuard.recordFatalError(error);
    throw error;
  }
  batchGuard.assertCurrent();
}

/**
 * Tracks and propagates fatal errors across the concurrent reads in
 * loadDatasetLocations.
 */
export const LocationLoadAbortGuard = {
  /** Creates a shared abort guard for one concurrent location load batch. */
  createBatchAbortGuard: _createBatchAbortGuard,
  /** Reports whether `error` is a fatal scope, access, or server refusal. */
  isFatalLocationError: _isFatalLocationError,
  /**
   * Records fatal errors and rethrows before local degradation when the batch
   * is aborted. `CatalogReads` has already ended access after a refusal.
   */
  rethrowIfLocationLoadAborted: _rethrowIfLocationLoadAborted,
};
