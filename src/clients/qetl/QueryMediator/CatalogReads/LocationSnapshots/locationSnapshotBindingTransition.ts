/**
 * Binding-revision transition cleanup and identical-scope in-flight matching
 * backing `LocationSnapshots`.
 */

import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { cancelAndRemoveFoundQueriesForDataset } from "@/clients/qetl/QueryMediator/CatalogReads/LocationSnapshots/locationSnapshotCleanup";
import {
  advanceDatasetFoundEpoch,
  advanceDatasetSnapshotEpoch,
  getDatasetFoundEpoch,
  getDatasetSnapshotEpoch,
  getInFlightRequest,
  getKnownBindingRevision,
  getProofForQuery,
  invalidateLocationProjection,
  setKnownBindingRevision,
} from "@/clients/qetl/QueryMediator/CatalogReads/LocationSnapshots/locationSnapshotState";
import { EMPTY_FOUND_LOCATIONS } from "@/clients/qetl/QueryMediator/CatalogReads/LocationSnapshots/locationSnapshotValidation";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { LocationReadScopeTicket } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import type {
  InFlightLocationRequest,
  LocationSnapshotKind,
  LocationSnapshotRequestToken,
  MatchProofOptions,
} from "@/clients/qetl/QueryMediator/CatalogReads/LocationSnapshots/LocationSnapshots.types";
import type { Query, QueryClient } from "@tanstack/react-query";

/** Reports whether an active in-flight request shares an identical current scope. */
export function isIdenticalInFlightScope(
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

/** Reports whether `query` already holds a valid unbound empty found state. */
export function isValidUnboundFoundQuery(
  options: Readonly<{
    queryClient: QueryClient;
    query: Query;
    ticket: Readonly<LocationReadScopeTicket>;
    hasMatchingProof: (options: MatchProofOptions) => boolean;
  }>,
): boolean {
  const { queryClient, query, ticket, hasMatchingProof } = options;
  const proof = getProofForQuery(query);
  if (
    proof !== undefined &&
    proof.snapshotValue === EMPTY_FOUND_LOCATIONS &&
    hasMatchingProof({
      queryClient,
      query,
      kind: "found",
      ticket,
      bindingRevision: null,
    })
  ) {
    return true;
  }
  const inFlight = getInFlightRequest(query);
  return (
    inFlight !== undefined &&
    isIdenticalInFlightScope({
      inFlight,
      kind: "found",
      ticket,
      bindingRevision: null,
    })
  );
}

/**
 * Applies binding revision transitions when a binding snapshot publishes:
 * evicts bound found queries on revision change, preserves already-verified
 * empty unbound found queries across unchanged `null -> null` refreshes, and
 * records the active binding revision.
 */
export function applyBindingTransitionOnPublish(
  options: Readonly<{
    queryClient: QueryClient;
    token: LocationSnapshotRequestToken;
    bindingRevision: string | null;
    excludeFoundQuery?: Query;
    hasMatchingProof: (options: MatchProofOptions) => boolean;
  }>,
): Readonly<{ snapshotEpoch: number; foundEpoch: number }> {
  const {
    queryClient,
    token,
    bindingRevision,
    excludeFoundQuery,
    hasMatchingProof,
  } = options;
  let snapshotEpoch = token.snapshotEpoch;
  let foundEpoch = token.foundEpoch;
  const previousRevision =
    token.priorValidProof?.bindingRevision ??
    getKnownBindingRevision(token.ticket.datasetId);
  const revisionChanged =
    previousRevision !== undefined && previousRevision !== bindingRevision;
  if (revisionChanged) {
    foundEpoch = advanceDatasetFoundEpoch(token.ticket.datasetId);
    cancelAndRemoveFoundQueriesForDataset({
      queryClient,
      datasetId: token.ticket.datasetId,
      excludeQuery: excludeFoundQuery,
    });
    snapshotEpoch = advanceDatasetSnapshotEpoch(token.ticket.datasetId);
    invalidateLocationProjection(token.ticket.datasetId);
  } else if (bindingRevision === null) {
    const affected = cancelAndRemoveFoundQueriesForDataset({
      queryClient,
      datasetId: token.ticket.datasetId,
      excludeQuery: excludeFoundQuery,
      preserveQuery: (query) => {
        return isValidUnboundFoundQuery({
          queryClient,
          query,
          ticket: token.ticket,
          hasMatchingProof,
        });
      },
    });
    if (affected > 0) {
      foundEpoch = advanceDatasetFoundEpoch(token.ticket.datasetId);
    }
  }
  setKnownBindingRevision({
    datasetId: token.ticket.datasetId,
    revision: bindingRevision,
  });
  return { snapshotEpoch, foundEpoch };
}

/** Removes any mismatched found query when a dataset is confirmed unbound. */
export function clearFoundQueriesForUnboundDataset(
  options: Readonly<{
    queryClient: QueryClient;
    datasetId: Dataset.Id;
    ticket?: Readonly<LocationReadScopeTicket>;
    hasMatchingProof: (options: MatchProofOptions) => boolean;
  }>,
): void {
  const { queryClient, datasetId, ticket, hasMatchingProof } = options;
  cancelAndRemoveFoundQueriesForDataset({
    queryClient,
    datasetId,
    preserveQuery:
      ticket === undefined
        ? undefined
        : (query) => {
            return isValidUnboundFoundQuery({
              queryClient,
              query,
              ticket,
              hasMatchingProof,
            });
          },
  });
}
