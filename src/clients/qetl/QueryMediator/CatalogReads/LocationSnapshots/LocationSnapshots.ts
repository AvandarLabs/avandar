import {
  ensureLocationSnapshotCacheObserver,
  isObserverProofCurrentForQuery,
  promotePendingPublicationIfValid,
} from "@/clients/qetl/QueryMediator/CatalogReads/LocationSnapshots/locationSnapshotCacheObserver";
import {
  cancelAndRemoveFoundQueriesForDataset,
  captureBuilderDiscardGuard,
  discardBuilderQueryIfOwned,
  discardLocationQueryIfOwned,
} from "@/clients/qetl/QueryMediator/CatalogReads/LocationSnapshots/locationSnapshotCleanup";
import {
  assertLocationSnapshotRequestCurrent,
  beginLocationSnapshotRequest,
  hasMatchingSnapshotProof,
  prepareLocationQueryBeforeFetch,
  stageLocationSnapshotPublication,
} from "@/clients/qetl/QueryMediator/CatalogReads/LocationSnapshots/locationSnapshotGuards";
import {
  consumeExplicitRefetchForQuery,
  deleteInFlightRequest,
  getInFlightRequest,
  getProofForQuery,
  resetLocationSnapshotStateForTest,
  runWithFoundBuilderBootstrap,
  setExplicitRefetchForQuery,
} from "@/clients/qetl/QueryMediator/CatalogReads/LocationSnapshots/locationSnapshotState";
import {
  getGeocodingBindingRevision,
  normalizeLocationCatalogError,
  validateAndFreezeBinding,
  validateAndFreezeFoundLocations,
} from "@/clients/qetl/QueryMediator/CatalogReads/LocationSnapshots/locationSnapshotValidation";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type {
  LocationSnapshotKind,
  LocationSnapshotRequestToken,
} from "@/clients/qetl/QueryMediator/CatalogReads/LocationSnapshots/LocationSnapshots.types";
import type { QueryClient, QueryKey } from "@tanstack/react-query";

export {
  EMPTY_FOUND_LOCATIONS,
  getGeocodingBindingRevision,
} from "@/clients/qetl/QueryMediator/CatalogReads/LocationSnapshots/locationSnapshotValidation";
export type {
  LocationBuilderDiscardGuard,
  LocationSnapshotKind,
  LocationSnapshotProof,
  LocationSnapshotRequestToken,
} from "@/clients/qetl/QueryMediator/CatalogReads/LocationSnapshots/LocationSnapshots.types";

function _selectVerifiedSnapshot<Data>(
  options: Readonly<{
    queryClient: QueryClient;
    queryKey: QueryKey;
    kind: LocationSnapshotKind;
    datasetId: Dataset.Id;
    data: Data;
  }>,
): Data | undefined {
  const { queryClient, queryKey, kind, datasetId, data } = options;
  const query = queryClient.getQueryCache().find({ queryKey });
  if (query === undefined) {
    return undefined;
  }
  promotePendingPublicationIfValid({ queryClient, query });
  if (
    !isObserverProofCurrentForQuery({ queryClient, query, kind, datasetId }) ||
    query.state.data !== data
  ) {
    return undefined;
  }
  return data;
}

/**
 * Validates, freezes, tracks, and invalidates shared location settings and
 * found-location snapshots on the TanStack QueryCache.
 *
 * Used by `CatalogReads` and dataset load pipelines to tie cached location
 * snapshots to exact authenticated scopes, binding revisions, and Query
 * instances without retaining an unbounded secondary cache.
 */
export const LocationSnapshots = {
  /** Computes a stable revision string for location settings. */
  getBindingRevision: getGeocodingBindingRevision,
  /** Validates and freezes a location settings binding for `ticket`. */
  validateAndFreezeBinding,
  /** Validates and freezes a complete found-location list for `ticket`. */
  validateAndFreezeFoundLocations,
  /** Normalizes a catalog failure into a fixed safe error without raw causes. */
  normalizeError: normalizeLocationCatalogError,
  /** Attaches QueryCache invalidation and eviction observers to `queryClient`. */
  ensureObserved: ensureLocationSnapshotCacheObserver,
  /** Returns the stored snapshot proof for a live Query, if any. */
  getProof: getProofForQuery,
  /** Reports whether `query` holds a current proof matching `ticket`. */
  hasMatchingProof: hasMatchingSnapshotProof,
  /** Reports whether `query` holds a valid proof for the active session. */
  hasValidObserverProof: isObserverProofCurrentForQuery,
  /** Synchronously withholds observer data that lacks a matching valid proof. */
  selectVerifiedSnapshot: _selectVerifiedSnapshot,
  /** Deduplicates identical in-flight scopes and evicts unverified entries. */
  prepareQueryBeforeFetch: prepareLocationQueryBeforeFetch,
  /** Registers a new monitored request on `liveQuery` with monotone ID guards. */
  beginRequest: beginLocationSnapshotRequest,
  /** Verifies signal, scope, epochs, request ID, and query-instance identity. */
  assertRequestCurrent: assertLocationSnapshotRequestCurrent,
  /** Stages a verified frozen snapshot for synchronous promotion on `setData`. */
  stagePublication: stageLocationSnapshotPublication,
  /** Discards stale cached data and proofs only if `token` still owns the Query. */
  discardOnUnsafeFailure: discardLocationQueryIfOwned,
  /** Discards stale data on pre-token builder failure only if `guard` still owns the Query. */
  discardBuilderOnUnsafeFailure: discardBuilderQueryIfOwned,
  /** Captures a pre-token monotone guard for a dataset-only builder attempt. */
  captureBuilderDiscardGuard,
  /** Runs a binding lookup while protecting an active found query from bootstrap cleanup. */
  runWithFoundBuilderBootstrap,
  /** Records whether an upcoming builder fetch on `query` is an explicit refetch. */
  setExplicitRefetch: setExplicitRefetchForQuery,
  /** Consumes and returns whether the current builder fetch is an explicit refetch. */
  consumeExplicitRefetch: consumeExplicitRefetchForQuery,
  /** Removes any mismatched found query when a dataset is confirmed unbound. */
  clearFoundQueriesForUnboundDataset: (
    options: Readonly<{ queryClient: QueryClient; datasetId: Dataset.Id }>,
  ): void => {
    cancelAndRemoveFoundQueriesForDataset(options);
  },
  /** Releases active in-flight marker on `liveQuery` after `queryFn` settles. */
  finishRequest: (token: LocationSnapshotRequestToken): void => {
    const active = getInFlightRequest(token.liveQuery);
    if (active?.requestId === token.requestId) {
      deleteInFlightRequest(token.liveQuery);
    }
  },
  /** Resets module snapshot state between tests. */
  resetForTest: resetLocationSnapshotStateForTest,
};
