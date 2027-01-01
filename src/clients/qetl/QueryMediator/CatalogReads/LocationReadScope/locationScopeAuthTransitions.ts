/**
 * Auth-event and session-sync transitions for `LocationReadScope`: advances
 * generations synchronously on sign-out, account replacement, same-account new
 * login, and missing identity while ignoring late initial session reads.
 */

import { purgeUnownedLocationQueries } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/locationQueryCacheCleanup";
import { LocationReadScopeError } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScopeError";
import {
  advanceSessionGeneration,
  getScopeDependencies,
  getWorkspaceEpoch,
  normalizeScopeId,
  refreshDesktopLocationMirror,
  restartStrandedLocationQueries,
  scopeState,
} from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/locationScopeState";
import { isTicketCurrent } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/locationScopeTicketHelpers";
import { outdatePendingRequestsOnTokenRefresh } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/outdatedRefusals";
import type { User } from "$/models/User/User";
import type {
  LocationReadScopeAuthChangeOptions,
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
  scopeState.authenticatedSessionId = undefined;
  scopeState.isSignedOut = true;
  scopeState.signOutSequence += 1;
  advanceSessionGeneration({
    reason: event === "SIGNED_OUT" ? "signed-out" : "missing-identity",
    invalidateAuthAndColumns: true,
  });
}

function _applyInitialSession(
  options: Readonly<{
    normalizedUserId: User.Id;
    normalizedSessionId: string | undefined;
  }>,
): void {
  const { normalizedUserId, normalizedSessionId } = options;
  if (
    scopeState.authenticatedUserId === normalizedUserId &&
    !scopeState.isSignedOut
  ) {
    if (normalizedSessionId !== undefined) {
      scopeState.authenticatedSessionId = normalizedSessionId;
    }
    purgeUnownedLocationQueries({
      queryClient: getScopeDependencies().queryClient,
      isTicketCurrent,
    });
    return;
  }
  const hadDifferentOwner = _hasDifferentPreviousOwner(normalizedUserId);
  scopeState.authenticatedUserId = normalizedUserId;
  scopeState.lastAuthenticatedUserId = normalizedUserId;
  scopeState.authenticatedSessionId = normalizedSessionId;
  scopeState.isSignedOut = false;
  advanceSessionGeneration({
    reason: hadDifferentOwner ? "account-switch" : "initial-session",
    invalidateAuthAndColumns: hadDifferentOwner,
  });
}

function _applySameUserSignedIn(
  options: Readonly<{
    hadSameSignedInUser: boolean;
    previousSessionId: string | undefined;
    normalizedSessionId: string | undefined;
  }>,
): void {
  const { hadSameSignedInUser, previousSessionId, normalizedSessionId } =
    options;
  if (
    hadSameSignedInUser &&
    normalizedSessionId !== undefined &&
    previousSessionId !== undefined &&
    normalizedSessionId === previousSessionId
  ) {
    purgeUnownedLocationQueries({
      queryClient: getScopeDependencies().queryClient,
      isTicketCurrent,
    });
    restartStrandedLocationQueries();
    return;
  }
  scopeState.authenticatedSessionId = normalizedSessionId;
  advanceSessionGeneration({
    reason: "signed-in",
    invalidateAuthAndColumns: true,
  });
}

function _applySameUserTokenRefresh(
  options: Readonly<{
    hadSameSignedInUser: boolean;
    previousSessionId: string | undefined;
    normalizedSessionId: string | undefined;
    mirrorRefreshed: boolean;
  }>,
): void {
  const {
    hadSameSignedInUser,
    previousSessionId,
    normalizedSessionId,
    mirrorRefreshed,
  } = options;
  if (
    !hadSameSignedInUser ||
    (normalizedSessionId !== undefined &&
      previousSessionId !== undefined &&
      normalizedSessionId !== previousSessionId)
  ) {
    scopeState.authenticatedSessionId = normalizedSessionId;
    advanceSessionGeneration({
      reason: "token-refreshed",
      invalidateAuthAndColumns: true,
    });
    return;
  }
  scopeState.tokenRefreshCount += 1;
  if (mirrorRefreshed) {
    if (normalizedSessionId !== undefined) {
      scopeState.authenticatedSessionId = normalizedSessionId;
    }
    refreshDesktopLocationMirror();
    return;
  }
  if (previousSessionId === undefined && normalizedSessionId !== undefined) {
    scopeState.authenticatedSessionId = normalizedSessionId;
  }
  outdatePendingRequestsOnTokenRefresh();
  restartStrandedLocationQueries();
}

type AuthenticatedDispatchOptions = Readonly<{
  event: AuthChangeEvent;
  hadSameSignedInUser: boolean;
  previousSessionId: string | undefined;
  normalizedSessionId: string | undefined;
  mirrorRefreshed: boolean;
}>;

function _dispatchSameOwnerAuthEvent(
  options: AuthenticatedDispatchOptions,
): void {
  const { event, previousSessionId, normalizedSessionId } = options;
  if (event === "SIGNED_IN") {
    _applySameUserSignedIn(options);
    return;
  }
  if (event === "TOKEN_REFRESHED") {
    _applySameUserTokenRefresh(options);
    return;
  }
  if (previousSessionId === undefined && normalizedSessionId !== undefined) {
    scopeState.authenticatedSessionId = normalizedSessionId;
  }
  purgeUnownedLocationQueries({
    queryClient: getScopeDependencies().queryClient,
    isTicketCurrent,
  });
}

function _applyAuthenticatedEvent(
  options: Readonly<{
    event: AuthChangeEvent;
    normalizedUserId: User.Id;
    normalizedSessionId: string | undefined;
    mirrorRefreshed: boolean;
  }>,
): void {
  const { event, normalizedUserId, normalizedSessionId, mirrorRefreshed } =
    options;
  const hadSameSignedInUser =
    !scopeState.isSignedOut &&
    scopeState.authenticatedUserId === normalizedUserId;
  const isOwnerReplacement =
    scopeState.isSignedOut || _hasDifferentPreviousOwner(normalizedUserId);
  const previousSessionId = scopeState.authenticatedSessionId;
  scopeState.authenticatedUserId = normalizedUserId;
  scopeState.lastAuthenticatedUserId = normalizedUserId;
  scopeState.isSignedOut = false;
  if (isOwnerReplacement) {
    scopeState.authenticatedSessionId = normalizedSessionId;
    advanceSessionGeneration({
      reason: "account-switch",
      invalidateAuthAndColumns: true,
    });
    return;
  }
  _dispatchSameOwnerAuthEvent({
    event,
    hadSameSignedInUser,
    previousSessionId,
    normalizedSessionId,
    mirrorRefreshed,
  });
}

function _applyMissingIdentitySync(): {
  ownerChanged: boolean;
  sessionGeneration: number;
} {
  const hadOwner =
    scopeState.authenticatedUserId !== undefined || !scopeState.isSignedOut;
  scopeState.authenticatedUserId = undefined;
  scopeState.authenticatedSessionId = undefined;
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

/** Applies auth callbacks synchronously while ignoring late initial reads. */
export function applyScopeAuthChange(
  options: Readonly<{
    event: AuthChangeEvent;
    userId: User.Id | string | null | undefined;
    authOptions?: LocationReadScopeAuthChangeOptions;
  }>,
): void {
  const { event, userId, authOptions } = options;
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
  const normalizedSessionId = normalizeScopeId(authOptions?.sessionId);
  if (event === "SIGNED_OUT" || normalizedUserId === undefined) {
    _applySignedOutOrMissingIdentity(event);
    return;
  }
  if (event === "INITIAL_SESSION") {
    _applyInitialSession({ normalizedUserId, normalizedSessionId });
    return;
  }
  _applyAuthenticatedEvent({
    event,
    normalizedUserId,
    normalizedSessionId,
    mirrorRefreshed: authOptions?.mirrorRefreshed === true,
  });
}

/** Syncs an observed session user and invalidates caches on owner switches. */
export function syncScopeAuthenticatedUser(
  userId: User.Id | string | null | undefined,
): { ownerChanged: boolean; sessionGeneration: number } {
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
    scopeState.authenticatedSessionId = undefined;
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
