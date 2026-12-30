/**
 * QueryCache scope records and synchronous cache cleanup helpers for
 * `LocationReadScope`: cancels in-flight reads without chaining onto
 * superseding fetches, resets observer data to `undefined`, clears observed
 * queries in place while removing unobserved location entries, and invalidates
 * authorization and column prefixes on owner changes.
 */

import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { LocationReadScopeTicket } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import type { Query, QueryClient, QueryKey } from "@tanstack/react-query";

/** Client query-key prefixes holding dataset location settings and rows. */
export const LOCATION_CLIENT_QUERY_PREFIXES = [
  "DatasetGeocodingBindingClient",
  "GeocodedAddressClient",
] as const;

/** Client query-key prefixes holding workspace authorization and columns. */
export const AUTH_AND_COLUMN_QUERY_PREFIXES = [
  "WorkspaceClient",
  "DatasetClient",
  "DatasetColumnClient",
  "ConceptClient",
] as const;

const WORKSPACE_AUTH_QUERY_PREFIXES = [
  "WorkspaceClient",
  "DatasetClient",
  "ConceptClient",
] as const;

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

function _resetQueryObserverState(query: Query): void {
  void query.cancel({ revert: true, silent: false });
  query.setState({
    ...query.state,
    data: undefined,
    dataUpdatedAt: 0,
    error: null,
    fetchFailureCount: 0,
    fetchFailureReason: null,
    status: "pending",
    fetchStatus: "idle",
    isInvalidated: true,
  });
}

function _removeLocationQuery(
  options: Readonly<{
    queryClient: QueryClient;
    query: Query;
    preserveAuthorizingDenial?: boolean;
  }>,
): void {
  scopeRecordByQuery.delete(options.query);
  if (
    options.preserveAuthorizingDenial === true &&
    authorizingLocationQueries.has(options.query)
  ) {
    if (options.query.state.data !== undefined) {
      options.query.setState({
        ...options.query.state,
        data: undefined,
        dataUpdatedAt: 0,
        status: "pending",
        isInvalidated: true,
      });
    }
    return;
  }
  _resetQueryObserverState(options.query);
  if (options.query.getObserversCount() === 0) {
    options.queryClient.getQueryCache().remove(options.query);
  }
}

function _whereClauseMatchesDatasetId(
  options: Readonly<{ whereClause: unknown; datasetId: Dataset.Id }>,
): boolean | undefined {
  const { whereClause, datasetId } = options;
  if (typeof whereClause !== "object" || whereClause === null) {
    return undefined;
  }
  const datasetFilter = (whereClause as Record<string, unknown>).dataset_id;
  if (typeof datasetFilter !== "object" || datasetFilter === null) {
    return undefined;
  }
  const filterRecord = datasetFilter as Record<string, unknown>;
  if (typeof filterRecord.eq === "string") {
    return filterRecord.eq === datasetId;
  }
  if (Array.isArray(filterRecord.in)) {
    return filterRecord.in.includes(datasetId);
  }
  return undefined;
}

function _queryKeyMatchesDatasetId(
  options: Readonly<{ queryKey: QueryKey; datasetId: Dataset.Id }>,
): boolean {
  const { queryKey, datasetId } = options;
  if (queryKey.length <= 2) {
    return true;
  }
  const params = queryKey[2];
  if (typeof params === "string") {
    return params === datasetId;
  }
  if (typeof params !== "object" || params === null) {
    return true;
  }
  const paramRecord = params as Record<string, unknown>;
  if (typeof paramRecord.datasetId === "string") {
    return paramRecord.datasetId === datasetId;
  }
  const whereMatch = _whereClauseMatchesDatasetId({
    whereClause: paramRecord.where,
    datasetId,
  });
  return whereMatch ?? true;
}

function _queryMatchesDataset(
  options: Readonly<{ query: Query; datasetId: Dataset.Id }>,
): boolean {
  const recordedDatasetId = scopeRecordByQuery.get(options.query)?.ticket
    .datasetId;
  if (recordedDatasetId !== undefined) {
    return recordedDatasetId === options.datasetId;
  }
  return _queryKeyMatchesDatasetId({
    queryKey: options.query.queryKey,
    datasetId: options.datasetId,
  });
}

function _findLocationQueries(queryClient: QueryClient): Query[] {
  const queryCache = queryClient.getQueryCache();
  return LOCATION_CLIENT_QUERY_PREFIXES.flatMap((prefix) => {
    return queryCache.findAll({ queryKey: [prefix] });
  });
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

/**
 * Cancels, resets observer state, clears scope records, and removes unobserved
 * matching location queries from `queryClient`. Returns active observed query
 * keys in prefix order so callers can restart them after emitting scope events.
 */
export function cancelResetAndRemoveLocationQueries(
  options: Readonly<{
    queryClient: QueryClient;
    datasetId?: Dataset.Id;
    predicate?: (query: Query) => boolean;
    preserveAuthorizingDenial?: boolean;
  }>,
): QueryKey[] {
  const { queryClient, datasetId, predicate, preserveAuthorizingDenial } =
    options;
  const matchingQueries = _findLocationQueries(queryClient).filter((query) => {
    if (
      datasetId !== undefined &&
      !_queryMatchesDataset({ query, datasetId })
    ) {
      return false;
    }
    return predicate === undefined || predicate(query);
  });
  const activeObservedQueryKeys = matchingQueries
    .filter((query) => {
      return query.isActive();
    })
    .map((query) => {
      return query.queryKey;
    });
  matchingQueries.forEach((query) => {
    _removeLocationQuery({ queryClient, query, preserveAuthorizingDenial });
  });
  return activeObservedQueryKeys;
}

function _findActiveFetchingQueries(
  options: Readonly<{
    queryClient: QueryClient;
    prefixes: readonly string[];
  }>,
): Query[] {
  const queryCache = options.queryClient.getQueryCache();
  return options.prefixes.flatMap((prefix) => {
    return queryCache.findAll({ queryKey: [prefix] }).filter((query) => {
      return query.isActive() && query.state.fetchStatus !== "idle";
    });
  });
}

function _cancelAndInvalidateQueryPrefixes(
  options: Readonly<{
    queryClient: QueryClient;
    prefixes: readonly string[];
    restartActiveFetching?: boolean;
  }>,
): void {
  const { queryClient, prefixes, restartActiveFetching = false } = options;
  const interruptedActiveQueries = restartActiveFetching
    ? _findActiveFetchingQueries({ queryClient, prefixes })
    : [];
  prefixes.forEach((prefix) => {
    void queryClient.cancelQueries(
      { queryKey: [prefix] },
      { revert: true, silent: false },
    );
    void queryClient.invalidateQueries({
      queryKey: [prefix],
      refetchType: "none",
    });
  });
  interruptedActiveQueries.forEach((query) => {
    void queryClient.refetchQueries({
      queryKey: query.queryKey,
      exact: true,
      type: "active",
    });
  });
}

/**
 * Cancels in-flight reads and marks cached authorization and column entries
 * invalidated so the next read fetches fresh data for the active owner.
 * When `restartActiveFetching` is true, restarts only active queries that
 * were already fetching so same-user refresh or reconnect never stalls UI.
 */
export function cancelAndInvalidateAuthAndColumnQueries(
  options: Readonly<{
    queryClient: QueryClient;
    restartActiveFetching?: boolean;
  }>,
): void {
  _cancelAndInvalidateQueryPrefixes({
    queryClient: options.queryClient,
    prefixes: AUTH_AND_COLUMN_QUERY_PREFIXES,
    restartActiveFetching: options.restartActiveFetching,
  });
}

/**
 * Cancels in-flight reads and invalidates cached workspace membership, dataset,
 * and concept entries when workspace access is denied.
 */
export function cancelAndInvalidateWorkspaceAuthQueries(
  queryClient: QueryClient,
): void {
  _cancelAndInvalidateQueryPrefixes({
    queryClient,
    prefixes: WORKSPACE_AUTH_QUERY_PREFIXES,
  });
}

/**
 * Removes a single location query when it has no valid matching scope record
 * (such as an unowned hydrated entry). Returns whether an entry was evicted.
 */
export function evictUnownedLocationEntry(
  options: Readonly<{
    queryClient: QueryClient;
    queryKey: QueryKey;
    ticket: LocationReadScopeTicket;
    isTicketCurrent: (ticket: Readonly<LocationReadScopeTicket>) => boolean;
  }>,
): boolean {
  const query = options.queryClient.getQueryCache().find({
    queryKey: options.queryKey,
  });
  if (query === undefined) {
    return false;
  }
  if (
    hasMatchingLocationQueryScope({
      query,
      ticket: options.ticket,
      isTicketCurrent: options.isTicketCurrent,
    })
  ) {
    return false;
  }
  _removeLocationQuery({ queryClient: options.queryClient, query });
  return true;
}

/**
 * Purges location queries whose scope record is stale or missing, sparing empty
 * active in-flight queries when no scope change occurred.
 */
export function purgeUnownedLocationQueries(
  options: Readonly<{
    queryClient: QueryClient;
    isTicketCurrent: (ticket: Readonly<LocationReadScopeTicket>) => boolean;
  }>,
): void {
  cancelResetAndRemoveLocationQueries({
    queryClient: options.queryClient,
    predicate: (query) => {
      const record = scopeRecordByQuery.get(query);
      if (record === undefined) {
        return (
          query.state.data !== undefined || query.state.fetchStatus === "idle"
        );
      }
      return (
        record.dataUpdateCount !== query.state.dataUpdateCount ||
        !options.isTicketCurrent(record.ticket)
      );
    },
  });
}
