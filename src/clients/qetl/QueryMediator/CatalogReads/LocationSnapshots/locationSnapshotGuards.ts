/**
 * Proof matching, identical-scope deduplication, request-token lifecycle, and
 * publication staging helpers backing `LocationSnapshots`.
 */

import {
  LocationReadScope,
  LocationReadScopeError,
} from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { ensureLocationSnapshotCacheObserver } from "@/clients/qetl/QueryMediator/CatalogReads/LocationSnapshots/locationSnapshotCacheObserver";
import {
  cancelAndRemoveFoundQueriesForDataset,
  cancelResetAndRemoveLocationQuery,
} from "@/clients/qetl/QueryMediator/CatalogReads/LocationSnapshots/locationSnapshotCleanup";
import {
  advanceDatasetFoundEpoch,
  advanceDatasetSnapshotEpoch,
  getDatasetFoundEpoch,
  getDatasetSnapshotEpoch,
  getInFlightRequest,
  getKnownBindingRevision,
  getProofForQuery,
  invalidateLocationProjection,
  isLatestRequestId,
  nextLocationRequestId,
  setInFlightRequest,
  setKnownBindingRevision,
  setLatestRequestId,
  setPendingPublication,
  withInternalQueryUpdate,
} from "@/clients/qetl/QueryMediator/CatalogReads/LocationSnapshots/locationSnapshotState";
import type { LocationReadScopeTicket } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import type {
  InFlightLocationRequest,
  LocationSnapshotKind,
  LocationSnapshotRequestToken,
  LocationSnapshotValue,
} from "@/clients/qetl/QueryMediator/CatalogReads/LocationSnapshots/LocationSnapshots.types";
import type { Query, QueryClient, QueryKey } from "@tanstack/react-query";

/** Options for matching a Query's snapshot proof against an authorized ticket. */
export type MatchProofOptions = Readonly<{
  queryClient: QueryClient;
  query: Query;
  kind: LocationSnapshotKind;
  ticket: Readonly<LocationReadScopeTicket>;
  bindingRevision?: string | null;
}>;

/** Options for preparing or beginning a guarded location snapshot request. */
export type LocationSnapshotRequestOptions = Readonly<{
  queryClient: QueryClient;
  queryKey: QueryKey;
  kind: LocationSnapshotKind;
  ticket: Readonly<LocationReadScopeTicket>;
  bindingRevision: string | null;
}>;

function _isIdenticalInFlightScope(
  options: Readonly<{
    inFlight: InFlightLocationRequest;
    kind: LocationSnapshotKind;
    ticket: Readonly<LocationReadScopeTicket>;
    bindingRevision: string | null;
  }>,
): boolean {
  const { inFlight, kind, ticket, bindingRevision } = options;
  if (!LocationReadScope.isCurrent(ticket)) {
    return false;
  }
  const sameScope =
    inFlight.kind === kind &&
    inFlight.ticket.userId === ticket.userId &&
    inFlight.ticket.workspaceId === ticket.workspaceId &&
    inFlight.ticket.datasetId === ticket.datasetId &&
    inFlight.ticket.sessionGeneration === ticket.sessionGeneration &&
    inFlight.ticket.datasetEpoch === ticket.datasetEpoch &&
    inFlight.ticket.platform === ticket.platform &&
    inFlight.workspaceEpoch ===
      LocationReadScope.getWorkspaceEpoch(ticket.workspaceId) &&
    inFlight.snapshotEpoch === getDatasetSnapshotEpoch(ticket.datasetId);
  if (!sameScope) {
    return false;
  }
  return (
    kind === "binding" ||
    (inFlight.foundEpoch === getDatasetFoundEpoch(ticket.datasetId) &&
      inFlight.bindingRevision === bindingRevision)
  );
}

function _evictMismatchedInFlightQuery(
  options: LocationSnapshotRequestOptions & Readonly<{ existing: Query }>,
): Query | undefined {
  const { existing, queryClient, kind, ticket, bindingRevision } = options;
  const inFlight = getInFlightRequest(existing);
  if (
    inFlight !== undefined &&
    _isIdenticalInFlightScope({ inFlight, kind, ticket, bindingRevision })
  ) {
    return existing;
  }
  if (kind === "found") {
    advanceDatasetFoundEpoch(ticket.datasetId);
  } else {
    advanceDatasetSnapshotEpoch(ticket.datasetId);
  }
  cancelResetAndRemoveLocationQuery({ queryClient, query: existing });
  return undefined;
}

function _applyBindingTransitionOnPublish(
  options: Readonly<{
    queryClient: QueryClient;
    token: LocationSnapshotRequestToken;
    bindingRevision: string | null;
    excludeFoundQuery?: Query;
  }>,
): Readonly<{ snapshotEpoch: number; foundEpoch: number }> {
  const { queryClient, token, bindingRevision, excludeFoundQuery } = options;
  let snapshotEpoch = token.snapshotEpoch;
  let foundEpoch = token.foundEpoch;
  const previousRevision =
    token.priorValidProof?.bindingRevision ??
    getKnownBindingRevision(token.ticket.datasetId);
  const revisionChanged =
    previousRevision !== undefined && previousRevision !== bindingRevision;
  if (revisionChanged || bindingRevision === null) {
    foundEpoch = advanceDatasetFoundEpoch(token.ticket.datasetId);
    cancelAndRemoveFoundQueriesForDataset({
      queryClient,
      datasetId: token.ticket.datasetId,
      excludeQuery: excludeFoundQuery,
    });
    if (revisionChanged) {
      snapshotEpoch = advanceDatasetSnapshotEpoch(token.ticket.datasetId);
      invalidateLocationProjection(token.ticket.datasetId);
    }
  }
  setKnownBindingRevision({
    datasetId: token.ticket.datasetId,
    revision: bindingRevision,
  });
  return { snapshotEpoch, foundEpoch };
}

/** Reports whether `query` holds a valid, current proof matching `ticket`. */
export function hasMatchingSnapshotProof(options: MatchProofOptions): boolean {
  const { queryClient, query, kind, ticket, bindingRevision } = options;
  if (!LocationReadScope.isCurrent(ticket) || query.state.isInvalidated) {
    return false;
  }
  const proof = getProofForQuery(query);
  if (
    proof === undefined ||
    proof.kind !== kind ||
    proof.dataUpdateCount !== query.state.dataUpdateCount ||
    query.state.status !== "success" ||
    query.state.data !== proof.snapshotValue ||
    queryClient.getQueryCache().find({ queryKey: query.queryKey }) !== query
  ) {
    return false;
  }
  const matchesIdentity =
    proof.userId === ticket.userId &&
    proof.workspaceId === ticket.workspaceId &&
    proof.datasetId === ticket.datasetId &&
    proof.sessionGeneration === ticket.sessionGeneration &&
    proof.workspaceEpoch ===
      LocationReadScope.getWorkspaceEpoch(ticket.workspaceId) &&
    proof.datasetEpoch === ticket.datasetEpoch &&
    proof.snapshotEpoch === getDatasetSnapshotEpoch(ticket.datasetId) &&
    proof.platform === ticket.platform;
  if (!matchesIdentity) {
    return false;
  }
  return (
    kind === "binding" ||
    (proof.foundEpoch === getDatasetFoundEpoch(ticket.datasetId) &&
      (bindingRevision === undefined ||
        proof.bindingRevision === bindingRevision))
  );
}

/** Deduplicates identical in-flight scopes and evicts unverified entries. */
export function prepareLocationQueryBeforeFetch(
  options: LocationSnapshotRequestOptions,
): Query | undefined {
  const { queryClient, queryKey, kind, ticket, bindingRevision } = options;
  ensureLocationSnapshotCacheObserver(queryClient);
  const existing = queryClient.getQueryCache().find({ queryKey });
  if (existing === undefined) {
    return undefined;
  }
  if (existing.state.fetchStatus !== "idle") {
    return _evictMismatchedInFlightQuery({ ...options, existing });
  }
  if (
    hasMatchingSnapshotProof({
      queryClient,
      query: existing,
      kind,
      ticket,
      bindingRevision: kind === "found" ? bindingRevision : undefined,
    })
  ) {
    return existing;
  }
  if (
    kind === "found" &&
    getProofForQuery(existing)?.bindingRevision !== bindingRevision
  ) {
    advanceDatasetFoundEpoch(ticket.datasetId);
    invalidateLocationProjection(ticket.datasetId);
  }
  cancelResetAndRemoveLocationQuery({ queryClient, query: existing });
  return undefined;
}

function _registerRequestToken(
  options: LocationSnapshotRequestOptions &
    Readonly<{ liveQuery: Query; priorValidProof: ReturnType<typeof getProofForQuery> }>,
): LocationSnapshotRequestToken {
  const { queryKey, kind, ticket, bindingRevision, liveQuery, priorValidProof } =
    options;
  const requestId = nextLocationRequestId();
  const workspaceEpoch = LocationReadScope.getWorkspaceEpoch(ticket.workspaceId);
  const snapshotEpoch = getDatasetSnapshotEpoch(ticket.datasetId);
  const foundEpoch = getDatasetFoundEpoch(ticket.datasetId);
  setLatestRequestId({ kind, datasetId: ticket.datasetId, requestId });
  setInFlightRequest({
    query: liveQuery,
    request: {
      requestId,
      kind,
      ticket,
      workspaceEpoch,
      snapshotEpoch,
      foundEpoch,
      bindingRevision,
    },
  });
  return Object.freeze({
    requestId,
    kind,
    queryKey,
    liveQuery,
    ticket,
    workspaceEpoch,
    snapshotEpoch,
    foundEpoch,
    bindingRevision,
    priorValidProof,
  });
}

/** Registers a monitored location request with monotone ID and epoch capture. */
export function beginLocationSnapshotRequest(
  options: LocationSnapshotRequestOptions,
): LocationSnapshotRequestToken {
  const { queryClient, queryKey, kind, ticket, bindingRevision } = options;
  ensureLocationSnapshotCacheObserver(queryClient);
  const liveQuery = queryClient.getQueryCache().find({ queryKey });
  if (liveQuery === undefined) {
    throw new LocationReadScopeError("dataset-epoch-mismatch");
  }
  const priorValidProof = hasMatchingSnapshotProof({
    queryClient,
    query: liveQuery,
    kind,
    ticket,
    bindingRevision: kind === "found" ? bindingRevision : undefined,
  })
    ? getProofForQuery(liveQuery)
    : undefined;
  if (liveQuery.state.data === undefined && liveQuery.state.isInvalidated) {
    withInternalQueryUpdate(liveQuery, () => {
      liveQuery.setState({ ...liveQuery.state, isInvalidated: false });
    });
  }
  return _registerRequestToken({ ...options, liveQuery, priorValidProof });
}

/** Verifies signal, scope, epochs, request watermark, and query identity. */
export function assertLocationSnapshotRequestCurrent(
  options: Readonly<{
    queryClient: QueryClient;
    token: LocationSnapshotRequestToken;
    signal?: AbortSignal;
  }>,
): void {
  const { queryClient, token, signal } = options;
  if (signal?.aborted) {
    throw new Error(
      token.kind === "binding"
        ? "Failed to read location settings"
        : "Failed to read found locations",
    );
  }
  LocationReadScope.assertCurrent(token.ticket);
  if (
    LocationReadScope.getWorkspaceEpoch(token.ticket.workspaceId) !==
    token.workspaceEpoch
  ) {
    throw new LocationReadScopeError("workspace-epoch-mismatch");
  }
  const epochsAndCacheValid =
    getDatasetSnapshotEpoch(token.ticket.datasetId) === token.snapshotEpoch &&
    (token.kind === "binding" ||
      getDatasetFoundEpoch(token.ticket.datasetId) === token.foundEpoch) &&
    isLatestRequestId({
      kind: token.kind,
      datasetId: token.ticket.datasetId,
      requestId: token.requestId,
    }) &&
    queryClient.getQueryCache().find({ queryKey: token.queryKey }) ===
      token.liveQuery;
  const knownRevision = getKnownBindingRevision(token.ticket.datasetId);
  const revisionValid =
    token.kind === "binding" ||
    knownRevision === undefined ||
    knownRevision === token.bindingRevision;
  if (!epochsAndCacheValid || !revisionValid) {
    throw new LocationReadScopeError("dataset-epoch-mismatch");
  }
}

/** Stages a verified snapshot and clears stale found queries on binding change. */
export function stageLocationSnapshotPublication<
  Value extends LocationSnapshotValue,
>(
  options: Readonly<{
    queryClient: QueryClient;
    token: LocationSnapshotRequestToken;
    snapshotValue: Value;
    bindingRevision: string | null;
    fetchedAt?: number;
    excludeFoundQuery?: Query;
  }>,
): Value {
  const {
    queryClient,
    token,
    snapshotValue,
    bindingRevision,
    fetchedAt,
    excludeFoundQuery,
  } = options;
  const nextEpochs =
    token.kind === "binding"
      ? _applyBindingTransitionOnPublish({
          queryClient,
          token,
          bindingRevision,
          excludeFoundQuery,
        })
      : { snapshotEpoch: token.snapshotEpoch, foundEpoch: token.foundEpoch };

  setPendingPublication({
    query: token.liveQuery,
    pending: {
      kind: token.kind,
      ticket: token.ticket,
      workspaceEpoch: token.workspaceEpoch,
      snapshotEpoch: nextEpochs.snapshotEpoch,
      foundEpoch: nextEpochs.foundEpoch,
      bindingRevision,
      requestId: token.requestId,
      fetchedAt: fetchedAt ?? Date.now(),
      snapshotValue,
    },
  });
  return snapshotValue;
}
