import { WorkspaceMembershipDeniedError } from "@/clients/qetl/assertWorkspaceMembership/WorkspaceMembershipDeniedError";
import { WorkspaceRelationsDeniedError } from "@/clients/qetl/assertWorkspaceRelations/WorkspaceRelationsDeniedError";
import {
  LocationReadScope,
  LocationReadScopeError,
} from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { isLocationAuthDeniedError } from "@/clients/qetl/QueryMediator/CatalogReads/LocationSnapshots/LocationSnapshots";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { LocationReadScopeTicket } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";

const FATAL_AUTH_ERROR_CODES: ReadonlySet<string> = new Set([
  "42501",
  "PGRST301",
  "PGRST302",
  "PGRST303",
]);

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

/** Creates a shared abort guard for one concurrent location load batch. */
export function createBatchAbortGuard(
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

/** Reports whether `error` is a fatal scope, access, or HTTP 401/403 denial. */
export function isFatalLocationError(error: unknown): boolean {
  if (
    error instanceof LocationReadScopeError ||
    error instanceof WorkspaceMembershipDeniedError ||
    error instanceof WorkspaceRelationsDeniedError ||
    isLocationAuthDeniedError(error)
  ) {
    return true;
  }
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    typeof error.code === "string" &&
    FATAL_AUTH_ERROR_CODES.has(error.code)
  );
}

/**
 * Records fatal errors, revokes session or dataset scope on HTTP 401/403
 * denials, and rethrows before local degradation when the batch is aborted.
 */
export function rethrowIfLocationLoadAborted(
  options: Readonly<{
    error: unknown;
    datasetId: Dataset.Id;
    batchGuard: BatchAbortGuard;
  }>,
): void {
  const { error, datasetId, batchGuard } = options;
  if (isFatalLocationError(error)) {
    batchGuard.recordFatalError(error);
    if (isLocationAuthDeniedError(error)) {
      if (error.status === 401) {
        LocationReadScope.revoke();
      } else {
        LocationReadScope.revoke(datasetId);
      }
    }
    throw error;
  }
  batchGuard.assertCurrent();
}
