import {
  ensureLocationSnapshotCacheObserver,
  isObserverProofCurrentForQuery,
  promotePendingPublicationIfValid,
} from "@/clients/qetl/QueryMediator/CatalogReads/LocationSnapshots/locationSnapshotCacheObserver";
import {
  assertLocationSnapshotRequestCurrent,
  beginLocationSnapshotRequest,
  hasMatchingSnapshotProof,
  prepareLocationQueryBeforeFetch,
  stageLocationSnapshotPublication,
} from "@/clients/qetl/QueryMediator/CatalogReads/LocationSnapshots/locationSnapshotGuards";
import {
  cancelAndClearQueryData,
  cancelAndRemoveFoundQueriesForDataset,
  consumePendingAuthReverify,
  deleteInFlightRequest,
  getInFlightRequest,
  getProofForQuery,
  markPendingAuthReverify,
  resetLocationSnapshotStateForTest,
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
import type { Query, QueryClient, QueryKey } from "@tanstack/react-query";

export {
  EMPTY_FOUND_LOCATIONS,
  getGeocodingBindingRevision,
} from "@/clients/qetl/QueryMediator/CatalogReads/LocationSnapshots/locationSnapshotValidation";
export type {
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
  /** Discards stale cached data and proofs on an unsafe failure. */
  discardOnUnsafeFailure: (
    options: Readonly<{ query: Query | undefined }>,
  ): void => {
    if (options.query === undefined) {
      return;
    }
    cancelAndClearQueryData({
      query: options.query,
      markInvalidated: true,
      cancelFetch: false,
    });
  },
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
  /** Flags a fresh query for dataset-only auth verification before reuse. */
  markPendingAuthReverify,
  /** Consumes a pending auth re-verification flag inside `queryFn`. */
  consumePendingAuthReverify,
  /** Resets module snapshot state between tests. */
  resetForTest: resetLocationSnapshotStateForTest,
};
