/**
 * Proof matching, identical-scope deduplication, request-token lifecycle, and
 * publication staging helpers backing `LocationSnapshots`.
 */

import {
  LocationReadScope,
  LocationReadScopeError,
} from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { areFoundRowsEqual } from "@/clients/qetl/QueryMediator/CatalogReads/LocationSnapshots/areFoundRowsEqual";
import {
  applyBindingTransitionOnPublish,
  clearFoundQueriesForUnboundDataset as clearUnboundFoundQueriesWithMatcher,
  isIdenticalInFlightScope,
} from "@/clients/qetl/QueryMediator/CatalogReads/LocationSnapshots/locationSnapshotBindingTransition";
import { ensureLocationSnapshotCacheObserver } from "@/clients/qetl/QueryMediator/CatalogReads/LocationSnapshots/locationSnapshotCacheObserver";
import { evictOrClearObservedLocationQuery } from "@/clients/qetl/QueryMediator/CatalogReads/LocationSnapshots/locationSnapshotCleanup";
import {
  advanceDatasetFoundEpoch,
  advanceDatasetSnapshotEpoch,
  getDatasetFoundEpoch,
  getDatasetSnapshotEpoch,
  getInFlightRequest,
  getKnownBindingRevision,
  getLatestBuilderAttemptId,
  getProofForQuery,
  invalidateLocationProjection,
  isLatestRequestId,
  nextLocationRequestId,
  setInFlightRequest,
  setLatestRequestId,
  setPendingPublication,
  withInternalQueryUpdate,
} from "@/clients/qetl/QueryMediator/CatalogReads/LocationSnapshots/locationSnapshotState";
import { EMPTY_FOUND_LOCATIONS } from "@/clients/qetl/QueryMediator/CatalogReads/LocationSnapshots/locationSnapshotValidation";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { LocationReadScopeTicket } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import type {
  LocationSnapshotRequestOptions,
  LocationSnapshotRequestToken,
  LocationSnapshotValue,
  MatchProofOptions,
  StageLocationSnapshotOptions,
} from "@/clients/qetl/QueryMediator/CatalogReads/LocationSnapshots/LocationSnapshots.types";
import type { Query, QueryClient } from "@tanstack/react-query";

function _evictMismatchedInFlightQuery(
  options: LocationSnapshotRequestOptions & Readonly<{ existing: Query }>,
): Query | undefined {
  const { existing, queryClient, kind, ticket, bindingRevision } = options;
  const inFlight = getInFlightRequest(existing);
  if (
    inFlight !== undefined &&
    isIdenticalInFlightScope({ inFlight, kind, ticket, bindingRevision })
  ) {
    return existing;
  }
  if (kind === "found") {
    advanceDatasetFoundEpoch(ticket.datasetId);
  } else {
    advanceDatasetSnapshotEpoch(ticket.datasetId);
  }
  evictOrClearObservedLocationQuery({
    queryClient,
    query: existing,
    cancelFetch: true,
  });
  return undefined;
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
  evictOrClearObservedLocationQuery({
    queryClient,
    query: existing,
    cancelFetch: false,
  });
  return undefined;
}

/** Removes any mismatched found query when a dataset is confirmed unbound. */
export function clearFoundQueriesForUnboundDataset(
  options: Readonly<{
    queryClient: QueryClient;
    datasetId: Dataset.Id;
    ticket?: Readonly<LocationReadScopeTicket>;
  }>,
): void {
  clearUnboundFoundQueriesWithMatcher({
    ...options,
    hasMatchingProof: hasMatchingSnapshotProof,
  });
}

function _captureRequestEpochs(ticket: LocationReadScopeTicket): {
  workspaceEpoch: number;
  snapshotEpoch: number;
  foundEpoch: number;
} {
  return {
    workspaceEpoch: LocationReadScope.getWorkspaceEpoch(ticket.workspaceId),
    snapshotEpoch: getDatasetSnapshotEpoch(ticket.datasetId),
    foundEpoch: getDatasetFoundEpoch(ticket.datasetId),
  };
}

function _registerRequestToken(
  options: LocationSnapshotRequestOptions &
    Readonly<{
      liveQuery: Query;
      priorValidProof: ReturnType<typeof getProofForQuery>;
    }>,
): LocationSnapshotRequestToken {
  const requestId = nextLocationRequestId();
  const epochs = _captureRequestEpochs(options.ticket);
  setLatestRequestId({
    kind: options.kind,
    datasetId: options.ticket.datasetId,
    requestId,
  });
  setInFlightRequest({
    query: options.liveQuery,
    request: {
      requestId,
      kind: options.kind,
      ticket: options.ticket,
      workspaceEpoch: epochs.workspaceEpoch,
      snapshotEpoch: epochs.snapshotEpoch,
      foundEpoch: epochs.foundEpoch,
      bindingRevision: options.bindingRevision,
    },
  });
  return Object.freeze({
    requestId,
    kind: options.kind,
    queryKey: options.queryKey,
    liveQuery: options.liveQuery,
    ticket: options.ticket,
    workspaceEpoch: epochs.workspaceEpoch,
    snapshotEpoch: epochs.snapshotEpoch,
    foundEpoch: epochs.foundEpoch,
    bindingRevision: options.bindingRevision,
    priorValidProof: options.priorValidProof,
  });
}

/**
 * Registers a monitored location request with monotone ID and epoch capture.
 */
export function beginLocationSnapshotRequest(
  options: LocationSnapshotRequestOptions,
): LocationSnapshotRequestToken {
  const { queryClient, queryKey, kind, ticket, bindingRevision, signal } =
    options;
  if (signal?.aborted) {
    throw new Error(
      kind === "binding"
        ? "Failed to read location settings"
        : "Failed to read found locations",
    );
  }
  LocationReadScope.assertCurrent(ticket);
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

function _areRequestEpochsAndCacheCurrent(
  options: Readonly<{
    queryClient: QueryClient;
    token: LocationSnapshotRequestToken;
  }>,
): boolean {
  const { queryClient, token } = options;
  const { kind, ticket, requestId } = token;
  const latestBuilderAttemptId = getLatestBuilderAttemptId({
    kind,
    datasetId: ticket.datasetId,
  });
  const knownRevision = getKnownBindingRevision(ticket.datasetId);
  return (
    getDatasetSnapshotEpoch(ticket.datasetId) === token.snapshotEpoch &&
    (kind === "binding" ||
      (getDatasetFoundEpoch(ticket.datasetId) === token.foundEpoch &&
        (knownRevision === undefined ||
          knownRevision === token.bindingRevision))) &&
    isLatestRequestId({ kind, datasetId: ticket.datasetId, requestId }) &&
    (latestBuilderAttemptId === undefined ||
      latestBuilderAttemptId <= requestId) &&
    queryClient.getQueryCache().find({ queryKey: token.queryKey }) ===
      token.liveQuery
  );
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
  if (!_areRequestEpochsAndCacheCurrent({ queryClient, token })) {
    throw new LocationReadScopeError("dataset-epoch-mismatch");
  }
}

/**
 * Whether a bound read confirmed exactly the found rows its query still holds a
 * valid proof of, so readers that used those rows stay current.
 */
function _hasUnchangedBoundRows(
  options: StageLocationSnapshotOptions<LocationSnapshotValue>,
): boolean {
  const { queryClient, token, snapshotValue, bindingRevision } = options;
  const { kind, liveQuery: query, priorValidProof: prior, ticket } = token;
  return (
    kind === "found" &&
    prior !== undefined &&
    prior === getProofForQuery(query) &&
    bindingRevision !== null &&
    bindingRevision === token.bindingRevision &&
    bindingRevision === prior.bindingRevision &&
    hasMatchingSnapshotProof({
      queryClient,
      query,
      kind,
      ticket,
      bindingRevision,
    }) &&
    areFoundRowsEqual({ priorValue: prior.snapshotValue, value: snapshotValue })
  );
}

function _computePublishedSnapshotEpochs<Value extends LocationSnapshotValue>(
  options: StageLocationSnapshotOptions<Value>,
): { snapshotEpoch: number; foundEpoch: number } {
  const {
    queryClient,
    token,
    snapshotValue,
    bindingRevision,
    excludeFoundQuery,
    skipBindingTransition,
  } = options;
  if (skipBindingTransition === true) {
    return { snapshotEpoch: token.snapshotEpoch, foundEpoch: token.foundEpoch };
  }
  if (token.kind === "binding") {
    return applyBindingTransitionOnPublish({
      queryClient,
      token,
      bindingRevision,
      excludeFoundQuery,
      hasMatchingProof: hasMatchingSnapshotProof,
    });
  }
  const publishedValue: LocationSnapshotValue = snapshotValue;
  const isUnchangedUnboundEmpty =
    bindingRevision === null &&
    publishedValue === EMPTY_FOUND_LOCATIONS &&
    (token.priorValidProof === undefined ||
      token.priorValidProof.bindingRevision === null);
  if (isUnchangedUnboundEmpty || _hasUnchangedBoundRows(options)) {
    return { snapshotEpoch: token.snapshotEpoch, foundEpoch: token.foundEpoch };
  }
  const foundEpoch = advanceDatasetFoundEpoch(token.ticket.datasetId);
  return { snapshotEpoch: token.snapshotEpoch, foundEpoch };
}

/** Stages a verified snapshot and clears stale found queries on change. */
export function stageLocationSnapshotPublication<
  Value extends LocationSnapshotValue,
>(options: StageLocationSnapshotOptions<Value>): Value {
  const { token, snapshotValue, bindingRevision, fetchedAt } = options;
  const nextEpochs = _computePublishedSnapshotEpochs(options);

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
