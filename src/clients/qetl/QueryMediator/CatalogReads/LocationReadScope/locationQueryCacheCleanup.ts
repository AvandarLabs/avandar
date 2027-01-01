/**
 * Synchronous QueryCache cleanup and invalidation helpers for
 * `LocationReadScope`: cancels in-flight reads without chaining onto
 * superseding fetches, resets observer data to `undefined`, clears observed
 * queries in place while removing unobserved location entries, and invalidates
 * catalog, authorization, and column prefixes cleanly.
 */

import {
  clearLocationQueryScope,
  getLocationQueryScope,
  hasMatchingLocationQueryScope,
  isAuthorizingLocationQuery,
} from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/locationQueryScopeRecords";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { LocationReadScopeTicket } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope.types";
import type { Query, QueryClient, QueryKey } from "@tanstack/react-query";

export {
  clearLocationQueryScope,
  getLocationQueryScope,
  hasMatchingLocationQueryScope,
  recordLocationQueryScope,
  runWithAuthorizingLocationQuery,
} from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/locationQueryScopeRecords";
export type { LocationQueryScopeRecord } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/locationQueryScopeRecords";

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
  clearLocationQueryScope(options.query);
  if (
    options.preserveAuthorizingDenial === true &&
    isAuthorizingLocationQuery(options.query)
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
  const recordedDatasetId = getLocationQueryScope(options.query)?.ticket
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

/**
 * Invalidates cached location, authorization, and column queries on reconnect
 * without cancelling ordinary queries, returning active observed location
 * query keys in prefix order for post-emit restart.
 */
export function invalidateCatalogQueriesOnReconnect(
  queryClient: QueryClient,
): QueryKey[] {
  const locationQueries = _findLocationQueries(queryClient);
  const activeLocationKeys = locationQueries
    .filter((query) => {
      return query.isActive();
    })
    .map((query) => {
      return query.queryKey;
    });
  locationQueries.forEach(clearLocationQueryScope);
  [
    ...LOCATION_CLIENT_QUERY_PREFIXES,
    ...AUTH_AND_COLUMN_QUERY_PREFIXES,
  ].forEach((prefix) => {
    void queryClient.invalidateQueries({
      queryKey: [prefix],
      refetchType: "none",
    });
  });
  return activeLocationKeys;
}

/**
 * Cancels in-flight reads and marks cached authorization and column entries
 * invalidated so the next read fetches fresh data for the active owner.
 * When `restartActiveFetching` is true, restarts only active queries that
 * were already fetching so same-user refresh never stalls UI.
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
 * Lists mounted location queries that hold no data and are not fetching, such
 * as after a failed read or a revocation. `restartStrandedLocationQueries`
 * refetches them, because TanStack never does so while they stay mounted.
 */
export function findStrandedLocationQueryKeys(
  queryClient: QueryClient,
): QueryKey[] {
  return _findLocationQueries(queryClient)
    .filter((query) => {
      return (
        query.isActive() &&
        query.state.fetchStatus === "idle" &&
        query.state.data === undefined
      );
    })
    .map((query) => {
      return query.queryKey;
    });
}

/**
 * Purges location queries whose scope record is stale or missing. Queries that
 * have neither a record nor data are spared: there is nothing to purge, and
 * resetting them would hide their error and mark loaded views for reload.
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
      const record = getLocationQueryScope(query);
      if (record === undefined) {
        return query.state.data !== undefined;
      }
      return (
        record.dataUpdateCount !== query.state.dataUpdateCount ||
        !options.isTicketCurrent(record.ticket)
      );
    },
  });
}
