/**
 * Tells refusals that answer an older request apart from refusals of the
 * access held now. A catalog request can outlive the access or the token it
 * was sent with, and a later reader of the same query waits on that request
 * instead of sending its own.
 */

import {
  AUTH_AND_COLUMN_QUERY_PREFIXES,
  LOCATION_CLIENT_QUERY_PREFIXES,
} from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/locationQueryCacheCleanup";
import { getScopeDependencies } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/locationScopeStore";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";

/** Client query-key prefixes holding what a dataset's rows are loaded with. */
const SOURCE_QUERY_PREFIXES = [
  "CsvFileDatasetClient",
  "DataDictionaryCodeListClient",
  "DictionaryBindingClient",
  "GoogleSheetsDatasetClient",
  "OpenDataDatasetClient",
  "PdfFileDatasetClient",
  "PostgresTableDatasetClient",
  "VirtualDatasetClient",
  "XlsxFileDatasetClient",
] as const;

/** Access a refusal can end: the whole session, or one dataset. */
export type RefusableAccess = "session" | Dataset.Id;

/** What was ended or replaced while the request was pending. */
type OutdatingChange = RefusableAccess | "token";

const changesByError = new WeakMap<object, Set<OutdatingChange>>();

function _rememberChanges(
  options: Readonly<{ changes: readonly OutdatingChange[]; error: unknown }>,
): void {
  const { changes, error } = options;
  if (typeof error !== "object" || error === null) {
    return;
  }
  const knownChanges = changesByError.get(error) ?? [];
  changesByError.set(error, new Set([...knownChanges, ...changes]));
}

function _rememberChangesForPendingRequests(
  options: Readonly<{
    changes: readonly OutdatingChange[];
    prefixes: readonly string[];
  }>,
): void {
  const { changes, prefixes } = options;
  const queryCache = getScopeDependencies().queryClient.getQueryCache();
  prefixes
    .flatMap((prefix) => {
      return queryCache.findAll({ queryKey: [prefix] });
    })
    .filter((query) => {
      return query.state.fetchStatus !== "idle";
    })
    .forEach((query) => {
      // This handler is attached before any later reader's, so the failure is
      // already remembered when that reader asks about it.
      void query.promise?.catch((error: unknown) => {
        _rememberChanges({ changes, error });
      });
    });
}

/**
 * Outdates the pending dataset, workspace, column, and source requests for the
 * access that just ended. Called when access is revoked, which cancels location
 * requests but lets these finish for the ordinary screens that share them.
 * They still count against any other access, and the change is remembered for
 * every request because the dataset and workspace lists name no dataset.
 */
export function outdatePendingRequestsOnRevocation(
  endedAccess: readonly RefusableAccess[],
): void {
  _rememberChangesForPendingRequests({
    changes: endedAccess,
    prefixes: [...AUTH_AND_COLUMN_QUERY_PREFIXES, ...SOURCE_QUERY_PREFIXES],
  });
}

/**
 * Outdates the pending catalog requests, which carry the token that a refresh
 * of the same session just replaced.
 */
export function outdatePendingRequestsOnTokenRefresh(): void {
  _rememberChangesForPendingRequests({
    changes: ["token"],
    prefixes: [
      ...LOCATION_CLIENT_QUERY_PREFIXES,
      ...AUTH_AND_COLUMN_QUERY_PREFIXES,
      ...SOURCE_QUERY_PREFIXES,
    ],
  });
}

/**
 * Whether `error` refuses a request that is older than `access` or, for the
 * session, than its token. A replaced token says nothing about a dataset: the
 * server accepted the token before it refused the data.
 */
export function isOutdatedRefusal(
  options: Readonly<{
    access: RefusableAccess;
    error: unknown;
    hasTokenRefreshed: boolean;
  }>,
): boolean {
  const { access, error, hasTokenRefreshed } = options;
  const changes =
    typeof error === "object" && error !== null
      ? changesByError.get(error)
      : undefined;
  return (
    changes?.has("session") === true ||
    changes?.has(access) === true ||
    (access === "session" &&
      (hasTokenRefreshed || changes?.has("token") === true))
  );
}
