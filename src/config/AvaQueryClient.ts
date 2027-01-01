import { getIsOnline } from "@avandar/browser-utils";
import { MutationCache, QueryCache, QueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { SessionExpiredError } from "$/ServerApiClient";
import { getRefusedReadStatusFromError } from "@/clients/datasets/GeocodedAddressClient/LocationAuthDeniedError";
import { WorkspaceMembershipDeniedError } from "@/clients/qetl/assertWorkspaceMembership/WorkspaceMembershipDeniedError";
import { WorkspaceRelationsDeniedError } from "@/clients/qetl/assertWorkspaceRelations/WorkspaceRelationsDeniedError";
import { LocationReadScopeError } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScopeError";
import { ConceptRelationDeniedError } from "@/clients/qetl/QueryMediator/conceptRelation/ConceptRelationDeniedError";
import { AppUpdateWait } from "@/lib/offline/AppUpdateWait/AppUpdateWait";
import { isAppUpdatingError } from "@/lib/offline/isAppUpdatingError/isAppUpdatingError";

const MINUTE_MS = 60 * 1000;
const HOUR_MS = 60 * MINUTE_MS;

const SCHEMA_MISMATCH_ERROR_CODES = new Set(["PGRST204", "42703", "22P02"]);

function _isSchemaMismatchError(error: unknown): boolean {
  try {
    if (error instanceof z.ZodError) {
      return true;
    }
    if (typeof error !== "object" || error === null || !("code" in error)) {
      return false;
    }
    const { code } = error;
    return typeof code === "string" && SCHEMA_MISMATCH_ERROR_CODES.has(code);
  } catch {
    return false;
  }
}

function _onCacheError(error: unknown): void {
  AppUpdateWait.reportError(error);
  if (!isAppUpdatingError(error) && _isSchemaMismatchError(error)) {
    void AppUpdateWait.checkForUpdate();
  }
}

/** Ava query client available to config callers. */
export const AvaQueryClient = new QueryClient({
  queryCache: new QueryCache({ onError: _onCacheError }),
  mutationCache: new MutationCache({ onError: _onCacheError }),
  defaultOptions: {
    queries: {
      // No background refetches: queries that should re-fetch on focus or
      // reconnect must opt in explicitly per `useQuery` call.
      refetchOnWindowFocus: false,
      refetchOnReconnect: false,

      // Still fetch on mount if the query is stale or absent. An answer read
      // at an unknown time (`updatedAt: 0`) is read again online even by a
      // query that never goes stale, since its age says nothing about it.
      refetchOnMount: (query) => {
        return query.state.dataUpdatedAt === 0 && getIsOnline()
          ? "always"
          : true;
      },

      // Online: 6 minutes (the prior baseline). Offline: never stale, so
      // React Query serves the persisted cache and does not try to refetch.
      staleTime: () => {
        return getIsOnline() ? 6 * MINUTE_MS : Number.POSITIVE_INFINITY;
      },

      // Keep unused query data around for 24h so navigating back to a
      // recently-visited screen does not re-fetch from scratch.
      gcTime: 24 * HOUR_MS,

      // Online: 1 retry on failure. Offline: do not retry because the call
      // is guaranteed to fail and the user already sees the offline banner.
      // A dead session is not retryable: the invoke wrapper already refreshed
      // once and gave up, so a retry would just repeat a failing 401.
      retry: (failureCount: number, error: unknown) => {
        if (error instanceof SessionExpiredError) {
          return false;
        }
        // An authorization refusal is a decision, not a fault. Retrying it
        // repeats the same membership or dataset-list read and reaches the same
        // answer, so it only delays the error the caller is waiting on. Both
        // halves of authorization are listed: the principal-level refusal and
        // the per-relation ones, for a dataset list or for a queried concept.
        // So are changed access and any read the server answered with 401 or
        // 403: the client already refreshed an expired token before sending
        // it, and a second try that fails another way would hide the refusal.
        if (
          error instanceof WorkspaceMembershipDeniedError ||
          error instanceof WorkspaceRelationsDeniedError ||
          error instanceof ConceptRelationDeniedError ||
          error instanceof LocationReadScopeError ||
          getRefusedReadStatusFromError(error) !== undefined
        ) {
          return false;
        }
        return getIsOnline() ? failureCount < 1 : false;
      },

      // "offlineFirst" lets the query lifecycle proceed with no network
      // (drawing from the persisted cache) instead of pausing in
      // React Query's default "online" mode.
      networkMode: "offlineFirst",
    },
    mutations: {
      // Most mutations are not idempotent: do not auto-retry.
      retry: 0,

      // Same rationale as queries: let mutations enqueue offline instead
      // of immediately erroring out.
      networkMode: "offlineFirst",
    },
  },
});
