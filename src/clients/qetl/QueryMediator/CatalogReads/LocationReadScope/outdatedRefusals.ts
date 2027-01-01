/**
 * Tells refusals that answer an older request apart from refusals of the
 * access held now. A catalog request can outlive the access or the token it
 * was sent with, and a later reader of the same query waits on that request
 * instead of sending its own.
 */

import { getRefusedReadStatusFromError } from "@/clients/datasets/GeocodedAddressClient/LocationAuthDeniedError";
import {
  AUTH_AND_COLUMN_QUERY_PREFIXES,
  LOCATION_CLIENT_QUERY_PREFIXES,
} from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/locationQueryCacheCleanup";
import { getScopeDependencies } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/locationScopeStore";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { Query } from "@tanstack/react-query";

/** What changed while the request was pending. */
type OutdatingChange = "access" | "token";

const changeByError = new WeakMap<object, OutdatingChange>();

function _rememberChange(
  options: Readonly<{ change: OutdatingChange; error: unknown }>,
): void {
  const { change, error } = options;
  if (typeof error !== "object" || error === null) {
    return;
  }
  // Changed access outdates more refusals than a changed token does, so a
  // token refresh never replaces it.
  if (changeByError.get(error) !== "access") {
    changeByError.set(error, change);
  }
}

function _namesAnyDataset(
  options: Readonly<{ query: Query; datasetIds: readonly Dataset.Id[] }>,
): boolean {
  return options.datasetIds.some((datasetId) => {
    return options.query.queryHash.includes(JSON.stringify(datasetId));
  });
}

function _rememberChangeForPendingRequests(
  options: Readonly<{
    change: OutdatingChange;
    prefixes: readonly string[];
    datasetIds?: readonly Dataset.Id[];
  }>,
): void {
  const { datasetIds } = options;
  const queryCache = getScopeDependencies().queryClient.getQueryCache();
  options.prefixes
    .flatMap((prefix) => {
      return queryCache.findAll({ queryKey: [prefix] });
    })
    .filter((query) => {
      return (
        query.state.fetchStatus !== "idle" &&
        (datasetIds === undefined || _namesAnyDataset({ query, datasetIds }))
      );
    })
    .forEach((query) => {
      // This handler is attached before any later reader's, so the failure is
      // already remembered when that reader asks about it.
      void query.promise?.catch((error: unknown) => {
        _rememberChange({ change: options.change, error });
      });
    });
}

/**
 * Outdates the pending dataset, workspace, and column requests. Called when
 * access is revoked, which cancels location requests but lets these finish
 * for the ordinary screens that share them. Ending access to `datasetIds`
 * outdates only the requests that name one of them, and ending the session,
 * which names none, outdates them all.
 */
export function outdatePendingRequestsOnRevocation(
  datasetIds?: readonly Dataset.Id[],
): void {
  _rememberChangeForPendingRequests({
    change: "access",
    prefixes: AUTH_AND_COLUMN_QUERY_PREFIXES,
    datasetIds,
  });
}

/**
 * Outdates the pending catalog requests, which carry the token that a refresh
 * of the same session just replaced.
 */
export function outdatePendingRequestsOnTokenRefresh(): void {
  _rememberChangeForPendingRequests({
    change: "token",
    prefixes: [
      ...LOCATION_CLIENT_QUERY_PREFIXES,
      ...AUTH_AND_COLUMN_QUERY_PREFIXES,
    ],
  });
}

/**
 * Whether `error` refuses a request that is older than the access or the token
 * held now. A replaced token explains a 401, never a 403: the server accepted
 * the token before it refused the data.
 */
export function isOutdatedRefusal(
  options: Readonly<{ error: unknown; hasTokenRefreshed: boolean }>,
): boolean {
  const { error, hasTokenRefreshed } = options;
  const status = getRefusedReadStatusFromError(error);
  if (status === undefined || typeof error !== "object" || error === null) {
    return false;
  }
  const change = changeByError.get(error);
  return (
    change === "access" ||
    (status === 401 && (change === "token" || hasTokenRefreshed))
  );
}
