/**
 * Auth-event and session-sync transitions for `LocationReadScope`: advances
 * generations synchronously on sign-out, account replacement, same-account new
 * login, missing identity, and authenticated refresh while ignoring late
 * initial session reads.
 */

import { LocationReadScopeError } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScopeError";
import { purgeUnownedLocationQueries } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/locationQueryCacheCleanup";
import {
  advanceSessionGeneration,
  getScopeDependencies,
  getWorkspaceEpoch,
  normalizeScopeId,
  scopeState,
} from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/locationScopeState";
import { isTicketCurrent } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/locationScopeTicketHelpers";
import type { User } from "$/models/User/User";
import type {
  LocationReadScopeSessionReason,
  VerifyWorkspaceSessionEntryOptions,
} from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope.types";
import type { AuthChangeEvent } from "@supabase/supabase-js";

function _hasDifferentPreviousOwner(normalizedUserId: User.Id): boolean {
  return (
    (scopeState.authenticatedUserId !== undefined &&
      scopeState.authenticatedUserId !== normalizedUserId) ||
    (scopeState.lastAuthenticatedUserId !== undefined &&
      scopeState.lastAuthenticatedUserId !== normalizedUserId)
  );
}

function _applySignedOutOrMissingIdentity(event: AuthChangeEvent): void {
  scopeState.authenticatedUserId = undefined;
  scopeState.isSignedOut = true;
  scopeState.signOutSequence += 1;
  advanceSessionGeneration({
    reason: event === "SIGNED_OUT" ? "signed-out" : "missing-identity",
    invalidateAuthAndColumns: true,
  });
}

function _applyInitialSession(normalizedUserId: User.Id): void {
  if (
    scopeState.authenticatedUserId === normalizedUserId &&
    !scopeState.isSignedOut
  ) {
    purgeUnownedLocationQueries({
      queryClient: getScopeDependencies().queryClient,
      isTicketCurrent,
    });
    return;
  }
  const hadDifferentOwner = _hasDifferentPreviousOwner(normalizedUserId);
  scopeState.authenticatedUserId = normalizedUserId;
  scopeState.lastAuthenticatedUserId = normalizedUserId;
  scopeState.isSignedOut = false;
  advanceSessionGeneration({
    reason: hadDifferentOwner ? "account-switch" : "initial-session",
    invalidateAuthAndColumns: hadDifferentOwner,
  });
}

function _applyAuthenticatedEvent(
  options: Readonly<{ event: AuthChangeEvent; normalizedUserId: User.Id }>,
): void {
  const { event, normalizedUserId } = options;
  const isOwnerReplacement =
    scopeState.isSignedOut || _hasDifferentPreviousOwner(normalizedUserId);
  scopeState.authenticatedUserId = normalizedUserId;
  scopeState.lastAuthenticatedUserId = normalizedUserId;
  scopeState.isSignedOut = false;
  if (
    event === "SIGNED_IN" ||
    event === "TOKEN_REFRESHED" ||
    isOwnerReplacement
  ) {
    const reason: LocationReadScopeSessionReason = isOwnerReplacement
      ? "account-switch"
      : event === "SIGNED_IN"
        ? "signed-in"
        : "token-refreshed";
    advanceSessionGeneration({ reason, invalidateAuthAndColumns: true });
    return;
  }
  purgeUnownedLocationQueries({
    queryClient: getScopeDependencies().queryClient,
    isTicketCurrent,
  });
}

/** Applies auth callbacks synchronously while ignoring late initial reads. */
export function applyScopeAuthChange(
  options: Readonly<{
    event: AuthChangeEvent;
    userId: User.Id | string | null | undefined;
  }>,
): void {
  const { event, userId } = options;
  if (
    event === "INITIAL_SESSION" &&
    scopeState.hasObservedNonInitialAuthEvent
  ) {
    return;
  }
  if (event !== "INITIAL_SESSION") {
    scopeState.hasObservedNonInitialAuthEvent = true;
  }
  const normalizedUserId = normalizeScopeId(userId) as User.Id | undefined;
  if (event === "SIGNED_OUT" || normalizedUserId === undefined) {
    _applySignedOutOrMissingIdentity(event);
    return;
  }
  if (event === "INITIAL_SESSION") {
    _applyInitialSession(normalizedUserId);
    return;
  }
  _applyAuthenticatedEvent({ event, normalizedUserId });
}

function _applyMissingIdentitySync(): Readonly<{
  ownerChanged: boolean;
  sessionGeneration: number;
}> {
  const hadOwner =
    scopeState.authenticatedUserId !== undefined || !scopeState.isSignedOut;
  scopeState.authenticatedUserId = undefined;
  scopeState.isSignedOut = true;
  scopeState.signOutSequence += 1;
  scopeState.lastAdoptedSyncTransition = undefined;
  if (hadOwner) {
    advanceSessionGeneration({
      reason: "missing-identity",
      invalidateAuthAndColumns: true,
      preserveAuthorizingDenial: true,
    });
  }
  return {
    ownerChanged: hadOwner,
    sessionGeneration: scopeState.sessionGeneration,
  };
}

/** Syncs an observed session user and invalidates caches on owner switches. */
export function syncScopeAuthenticatedUser(
  userId: User.Id | string | null | undefined,
): Readonly<{ ownerChanged: boolean; sessionGeneration: number }> {
  const normalizedUserId = normalizeScopeId(userId) as User.Id | undefined;
  if (normalizedUserId === undefined) {
    return _applyMissingIdentitySync();
  }
  const ownerChanged = _hasDifferentPreviousOwner(normalizedUserId);
  const wasSignedOut = scopeState.isSignedOut;
  scopeState.authenticatedUserId = normalizedUserId;
  scopeState.lastAuthenticatedUserId = normalizedUserId;
  scopeState.isSignedOut = false;
  if (ownerChanged || wasSignedOut) {
    const adoptOwnerSwitch = !wasSignedOut && ownerChanged;
    const fromGeneration = scopeState.sessionGeneration;
    scopeState.lastAdoptedSyncTransition = adoptOwnerSwitch
      ? Object.freeze({ fromGeneration, toGeneration: fromGeneration + 1 })
      : undefined;
    advanceSessionGeneration({
      reason: ownerChanged ? "account-switch" : "signed-in",
      invalidateAuthAndColumns: ownerChanged,
      preserveAdoptedSyncTransition: adoptOwnerSwitch,
      preserveAuthorizingDenial: true,
    });
    return { ownerChanged, sessionGeneration: scopeState.sessionGeneration };
  }
  return {
    ownerChanged: false,
    sessionGeneration: scopeState.sessionGeneration,
  };
}

/**
 * Verifies that no sign-out, workspace denial, owner change, or unrelated
 * generation advance occurred across a workspace entry membership check.
 */
export function verifyWorkspaceSessionEntry(
  options: VerifyWorkspaceSessionEntryOptions,
): Readonly<{ sessionGeneration: number; workspaceEpoch: number }> {
  if (
    scopeState.isSignedOut ||
    scopeState.signOutSequence !== options.signOutSequenceBefore
  ) {
    throw new LocationReadScopeError("not-authenticated");
  }
  if (
    scopeState.authenticatedUserId !== undefined &&
    scopeState.authenticatedUserId !== options.userId
  ) {
    throw new LocationReadScopeError("owner-mismatch");
  }
  const currentWorkspaceEpoch = getWorkspaceEpoch(options.workspaceId);
  if (currentWorkspaceEpoch !== options.workspaceEpochBefore) {
    throw new LocationReadScopeError("workspace-epoch-mismatch");
  }
  const currentGeneration = scopeState.sessionGeneration;
  const adoptedTransition = scopeState.lastAdoptedSyncTransition;
  const adoptedCurrentSync =
    adoptedTransition !== undefined &&
    adoptedTransition.fromGeneration === options.generationBefore &&
    adoptedTransition.toGeneration === currentGeneration &&
    currentGeneration === options.generationBefore + 1 &&
    scopeState.authenticatedUserId === options.userId;
  if (currentGeneration !== options.generationBefore && !adoptedCurrentSync) {
    throw new LocationReadScopeError("session-generation-mismatch");
  }
  return Object.freeze({
    sessionGeneration: currentGeneration,
    workspaceEpoch: currentWorkspaceEpoch,
  });
}
