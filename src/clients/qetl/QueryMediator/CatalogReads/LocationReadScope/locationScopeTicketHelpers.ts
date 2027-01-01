/**
 * Ticket epoch recording and currentness validation helpers for
 * `LocationReadScope`.
 */

import { LocationReadScopeError } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScopeError";
import {
  getDatasetEpoch,
  getWorkspaceEpoch,
  normalizeScopeId,
  scopeState,
} from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/locationScopeState";
import type { LocationReadScopeTicket } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope.types";

const capturedWorkspaceEpochByTicket = new WeakMap<
  LocationReadScopeTicket,
  number
>();

/** Records the workspace epoch captured when `ticket` was minted. */
export function recordCapturedTicketWorkspaceEpoch(
  ticket: LocationReadScopeTicket,
): void {
  capturedWorkspaceEpochByTicket.set(
    ticket,
    getWorkspaceEpoch(ticket.workspaceId),
  );
}

/** Validates that `ticket` still matches the active session and epochs. */
export function assertTicketCurrent(
  ticket: Readonly<LocationReadScopeTicket>,
): void {
  if (
    normalizeScopeId(ticket.userId) === undefined ||
    normalizeScopeId(ticket.workspaceId) === undefined ||
    normalizeScopeId(ticket.datasetId) === undefined
  ) {
    throw new LocationReadScopeError("missing-identity");
  }
  if (scopeState.isSignedOut) {
    throw new LocationReadScopeError("not-authenticated");
  }
  if (
    scopeState.authenticatedUserId !== undefined &&
    scopeState.authenticatedUserId !== ticket.userId
  ) {
    throw new LocationReadScopeError("owner-mismatch");
  }
  if (ticket.sessionGeneration !== scopeState.sessionGeneration) {
    throw new LocationReadScopeError("session-generation-mismatch");
  }
  const capturedWorkspaceEpoch = capturedWorkspaceEpochByTicket.get(ticket);
  if (
    capturedWorkspaceEpoch !== undefined &&
    capturedWorkspaceEpoch !== getWorkspaceEpoch(ticket.workspaceId)
  ) {
    throw new LocationReadScopeError("workspace-epoch-mismatch");
  }
  if (ticket.datasetEpoch !== getDatasetEpoch(ticket.datasetId)) {
    throw new LocationReadScopeError("dataset-epoch-mismatch");
  }
  if (
    scopeState.currentPlatform !== undefined &&
    ticket.platform !== scopeState.currentPlatform
  ) {
    throw new LocationReadScopeError("platform-mismatch");
  }
}

/** Reports whether `ticket` still matches the active session and epochs. */
export function isTicketCurrent(
  ticket: Readonly<LocationReadScopeTicket>,
): boolean {
  try {
    assertTicketCurrent(ticket);
    return true;
  } catch {
    return false;
  }
}
