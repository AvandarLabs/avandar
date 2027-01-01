/**
 * Synchronous proof validation and pending-publication promotion helpers
 * backing `LocationSnapshots` observer gating and QueryCache events.
 */

import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import {
  deletePendingPublication,
  getDatasetFoundEpoch,
  getDatasetSnapshotEpoch,
  getKnownBindingRevision,
  getPendingPublication,
  getProofForQuery,
  isLatestRequestId,
  setKnownBindingRevision,
  setProofForQuery,
} from "@/clients/qetl/QueryMediator/CatalogReads/LocationSnapshots/locationSnapshotState";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type {
  LocationSnapshotConsumptionProof,
  LocationSnapshotKind,
  LocationSnapshotProof,
  PendingLocationSnapshot,
} from "@/clients/qetl/QueryMediator/CatalogReads/LocationSnapshots/LocationSnapshots.types";
import type { Query, QueryClient } from "@tanstack/react-query";

/** Extracts a frozen consumption proof from a live `LocationSnapshotProof`. */
export function makeConsumptionProofFromSnapshotProof(
  proof: LocationSnapshotProof,
): LocationSnapshotConsumptionProof {
  return Object.freeze({
    kind: proof.kind,
    datasetId: proof.datasetId,
    snapshotEpoch: proof.snapshotEpoch,
    foundEpoch: proof.foundEpoch,
    bindingRevision: proof.bindingRevision,
    requestId: proof.requestId,
  });
}

/**
 * Reports whether a previously consumed location snapshot proof still matches
 * the active per-dataset snapshot epochs and known binding revision.
 */
export function isConsumptionProofCurrent(
  proof: LocationSnapshotConsumptionProof,
): boolean {
  if (getDatasetSnapshotEpoch(proof.datasetId) !== proof.snapshotEpoch) {
    return false;
  }
  const knownRevision = getKnownBindingRevision(proof.datasetId);
  if (knownRevision !== undefined && knownRevision !== proof.bindingRevision) {
    return false;
  }
  if (proof.kind === "binding") {
    return true;
  }
  return getDatasetFoundEpoch(proof.datasetId) === proof.foundEpoch;
}

/** Reports whether proof scope, epochs, and binding revision are current. */
export function isProofScopeAndEpochsCurrent(
  proof: LocationSnapshotProof,
): boolean {
  const scopeCurrent =
    LocationReadScope.isCurrent({
      userId: proof.userId,
      workspaceId: proof.workspaceId,
      datasetId: proof.datasetId,
      sessionGeneration: proof.sessionGeneration,
      datasetEpoch: proof.datasetEpoch,
      platform: proof.platform,
    }) &&
    LocationReadScope.getWorkspaceEpoch(proof.workspaceId) ===
      proof.workspaceEpoch &&
    getDatasetSnapshotEpoch(proof.datasetId) === proof.snapshotEpoch;
  if (!scopeCurrent || proof.kind === "binding") {
    return scopeCurrent;
  }
  const knownRevision = getKnownBindingRevision(proof.datasetId);
  return (
    getDatasetFoundEpoch(proof.datasetId) === proof.foundEpoch &&
    (knownRevision === undefined || knownRevision === proof.bindingRevision)
  );
}

/** Reports whether a cached Query carries a valid proof for this session. */
export function isObserverProofCurrentForQuery(
  options: Readonly<{
    queryClient: QueryClient;
    query: Query;
    kind: LocationSnapshotKind;
    datasetId?: Dataset.Id;
  }>,
): boolean {
  const { queryClient, query, kind, datasetId } = options;
  if (LocationReadScope.isSignedOut() || query.state.isInvalidated) {
    return false;
  }
  const proof = getProofForQuery(query);
  if (
    proof === undefined ||
    proof.kind !== kind ||
    proof.dataUpdateCount !== query.state.dataUpdateCount ||
    query.state.status !== "success" ||
    query.state.data !== proof.snapshotValue ||
    (datasetId !== undefined && proof.datasetId !== datasetId) ||
    queryClient.getQueryCache().find({ queryKey: query.queryKey }) !== query
  ) {
    return false;
  }
  return isProofScopeAndEpochsCurrent(proof);
}

function _isPendingPublicationCurrent(
  options: Readonly<{
    queryClient: QueryClient;
    query: Query;
    pending: PendingLocationSnapshot;
  }>,
): boolean {
  const { queryClient, query, pending } = options;
  const { ticket, kind } = pending;
  const knownRevision = getKnownBindingRevision(ticket.datasetId);
  return (
    queryClient.getQueryCache().find({ queryKey: query.queryKey }) === query &&
    LocationReadScope.isCurrent(ticket) &&
    LocationReadScope.getWorkspaceEpoch(ticket.workspaceId) ===
      pending.workspaceEpoch &&
    getDatasetSnapshotEpoch(ticket.datasetId) === pending.snapshotEpoch &&
    (kind === "binding" ||
      (getDatasetFoundEpoch(ticket.datasetId) === pending.foundEpoch &&
        (knownRevision === undefined ||
          knownRevision === pending.bindingRevision))) &&
    isLatestRequestId({
      kind,
      datasetId: ticket.datasetId,
      requestId: pending.requestId,
    }) &&
    query.state.status === "success" &&
    query.state.data === pending.snapshotValue
  );
}

function _buildProofFromPending(
  options: Readonly<{ query: Query; pending: PendingLocationSnapshot }>,
): LocationSnapshotProof {
  const { query, pending } = options;
  const {
    userId,
    workspaceId,
    datasetId,
    sessionGeneration,
    datasetEpoch,
    platform,
  } = pending.ticket;
  return {
    kind: pending.kind,
    userId,
    workspaceId,
    datasetId,
    sessionGeneration,
    workspaceEpoch: pending.workspaceEpoch,
    datasetEpoch,
    snapshotEpoch: pending.snapshotEpoch,
    foundEpoch: pending.foundEpoch,
    platform,
    bindingRevision: pending.bindingRevision,
    dataUpdateCount: query.state.dataUpdateCount,
    requestId: pending.requestId,
    fetchedAt: pending.fetchedAt,
    snapshotValue: pending.snapshotValue,
  };
}

/**
 * Promotes a staged pending publication into a live `LocationSnapshotProof`
 * synchronously when `query.setData` completes and every guard still holds.
 */
export function promotePendingPublicationIfValid(
  options: Readonly<{ queryClient: QueryClient; query: Query }>,
): LocationSnapshotProof | undefined {
  const { queryClient, query } = options;
  const pending = getPendingPublication(query);
  if (pending === undefined) {
    return undefined;
  }
  deletePendingPublication(query);
  if (!_isPendingPublicationCurrent({ queryClient, query, pending })) {
    return undefined;
  }
  const proof = _buildProofFromPending({ query, pending });
  setProofForQuery({ query, proof });
  LocationReadScope.recordQueryScope({
    query,
    ticket: pending.ticket,
    dataUpdateCount: query.state.dataUpdateCount,
  });
  if (pending.kind === "binding") {
    setKnownBindingRevision({
      datasetId: pending.ticket.datasetId,
      revision: pending.bindingRevision,
    });
  }
  return proof;
}
