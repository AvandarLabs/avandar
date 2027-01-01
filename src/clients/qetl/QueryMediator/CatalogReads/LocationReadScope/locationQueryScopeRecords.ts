/**
 * WeakMap and WeakSet tracking associating verified `LocationReadScopeTicket`
 * proofs and in-flight authorization markers with TanStack `Query` instances.
 */

import type { LocationReadScopeTicket } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope.types";
import type { Query } from "@tanstack/react-query";

/** Scope ownership proof associated with a cached TanStack Query instance. */
export type LocationQueryScopeRecord = Readonly<{
  ticket: LocationReadScopeTicket;
  dataUpdateCount: number;
}>;

const scopeRecordByQuery = new WeakMap<Query, LocationQueryScopeRecord>();
const authorizingLocationQueries = new WeakSet<Query>();

/**
 * Marks `query` while dataset-only authorization executes inside its `queryFn`
 * so an authorization denial clears its cached data without cancelling the
 * query's own rejection into a generic `CancelledError`.
 */
export function runWithAuthorizingLocationQuery<Result>(
  options: Readonly<{ query: Query | undefined; run: () => Promise<Result> }>,
): Promise<Result> {
  const { query, run } = options;
  if (query === undefined) {
    return run();
  }
  authorizingLocationQueries.add(query);
  return run().finally(() => {
    authorizingLocationQueries.delete(query);
  });
}

/** Reports whether `query` is currently executing dataset-only auth checks. */
export function isAuthorizingLocationQuery(query: Query): boolean {
  return authorizingLocationQueries.has(query);
}

/** Records the verified scope ticket and update count on a live Query. */
export function recordLocationQueryScope(
  options: Readonly<{
    query: Query;
    ticket: LocationReadScopeTicket;
    dataUpdateCount?: number;
  }>,
): void {
  scopeRecordByQuery.set(
    options.query,
    Object.freeze({
      ticket: options.ticket,
      dataUpdateCount:
        options.dataUpdateCount ?? options.query.state.dataUpdateCount,
    }),
  );
}

/** Returns the recorded scope proof for a Query instance, if any. */
export function getLocationQueryScope(
  query: Query,
): LocationQueryScopeRecord | undefined {
  return scopeRecordByQuery.get(query);
}

/** Removes any recorded scope proof from a Query instance. */
export function clearLocationQueryScope(query: Query): void {
  scopeRecordByQuery.delete(query);
}

/** Reports whether a Query carries a matching current scope proof. */
export function hasMatchingLocationQueryScope(
  options: Readonly<{
    query: Query;
    ticket: LocationReadScopeTicket;
    isTicketCurrent: (ticket: Readonly<LocationReadScopeTicket>) => boolean;
  }>,
): boolean {
  const { query, ticket, isTicketCurrent } = options;
  if (!isTicketCurrent(ticket)) {
    return false;
  }
  const record = scopeRecordByQuery.get(query);
  if (record === undefined) {
    return false;
  }
  return (
    record.dataUpdateCount === query.state.dataUpdateCount &&
    record.ticket.userId === ticket.userId &&
    record.ticket.workspaceId === ticket.workspaceId &&
    record.ticket.datasetId === ticket.datasetId &&
    record.ticket.sessionGeneration === ticket.sessionGeneration &&
    record.ticket.datasetEpoch === ticket.datasetEpoch &&
    record.ticket.platform === ticket.platform
  );
}
