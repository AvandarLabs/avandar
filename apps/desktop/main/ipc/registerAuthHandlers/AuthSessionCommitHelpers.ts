import { AuthSessionHelpers } from "./AuthSessionHelpers";
import type { AuthContracts } from "../../../../../shared/platform/ipc/contracts/AuthContracts";
import type {
  DesktopSession,
  Owner,
} from "../../../../../shared/platform/ipc/contracts/BackgroundJobContracts";
import type {
  AuthTransportContext,
  KeychainQueueState,
  SupabaseTokenResponse,
} from "./AuthSessionHelpers";

const ORDINARY_REFRESH_THRESHOLD_MS = 60_000;

/** Mutable desktop auth state shared across auth and server-api handlers. */
export type MutableAuthState = {
  accessToken: { token: string; expiresAt: number } | null;
  user: { id: string; email: string } | null;
  mode: "online" | "offline-cached" | null;
  generation: number;
};

/**
 * Optional lifecycle hooks invoked by desktop auth IPC handlers.
 *
 * `onPrepareAuthenticatedSession` runs before persistence and aborts commit
 * if it throws. `onAuthenticated` runs after preparation as best-effort.
 */
export type AuthLifecycleHooks = {
  onPrepareAuthenticatedSession?: (
    userId: string,
    isCurrent: () => boolean,
  ) => Promise<void> | void;
  onAuthenticated?: (
    accessToken: string,
    userId: string,
    isCurrent: () => boolean,
  ) => Promise<void> | void;
  onOfflineSessionRestored?: (userId: string) => Promise<void> | void;
  onSignedOut?: () => Promise<void> | void;
};

/** Transport, auth state, and keychain queue needed to commit or restore. */
export type AuthCommitContext = AuthTransportContext & {
  authState: MutableAuthState;
  sessionControl: KeychainQueueState;
};

/** Active owner-fenced token refresh flight shared by concurrent callers. */
export type InFlightRefresh = {
  owner: Owner;
  promise: Promise<(typeof AuthContracts.refreshIfNeeded)["__response"]>;
};

/** Session lifecycle control state shared across desktop auth handlers. */
export type AuthRefreshControl = KeychainQueueState & {
  inFlightSignIn: Promise<unknown> | undefined;
  inFlightGetSession:
    | Promise<(typeof AuthContracts.getSession)["__response"]>
    | undefined;
  inFlightRefresh: InFlightRefresh | undefined;
  inFlightSignOut: Promise<unknown> | undefined;
  pendingTransition: object | undefined;
};

/** Context required to inspect, suspend, or refresh a desktop session. */
export type AuthRefreshContext = AuthTransportContext & {
  authState: MutableAuthState;
  sessionControl: AuthRefreshControl;
};

type CommitBaseOptions = {
  context: Readonly<AuthCommitContext>;
  hooks: Readonly<AuthLifecycleHooks>;
  isCurrent: () => boolean;
};

type PersistOrRollbackOptions = CommitBaseOptions & {
  data: SupabaseTokenResponse;
  expiresAt: number;
};

type RefreshOwnerOptions = {
  context: Readonly<AuthRefreshContext>;
  owner: Readonly<Owner>;
};

function _isAuthTransitioning(control: Readonly<AuthRefreshControl>): boolean {
  return (
    control.pendingTransition !== undefined ||
    control.inFlightSignIn !== undefined ||
    control.inFlightGetSession !== undefined ||
    control.inFlightSignOut !== undefined
  );
}

function _snapshotDesktopSession(
  context: Readonly<AuthRefreshContext>,
): DesktopSession {
  if (_isAuthTransitioning(context.sessionControl)) {
    return { kind: "transition" };
  }
  const { accessToken, user, mode, generation } = context.authState;
  if (accessToken === null || user === null || mode === null) {
    return { kind: "signedOut" };
  }
  return {
    kind: "session",
    owner: { userId: user.id, generation },
    mode,
    expiresAt: accessToken.expiresAt,
  };
}

function _suspendDesktopSession(
  options: Readonly<{
    context: Readonly<AuthRefreshContext>;
    expected: Readonly<Owner>;
    rejectedToken: string;
  }>,
): void {
  const { authState, sessionControl } = options.context;
  const { expected, rejectedToken } = options;
  if (
    _isAuthTransitioning(sessionControl) ||
    authState.accessToken === null ||
    authState.user === null ||
    authState.mode === null ||
    authState.user.id !== expected.userId ||
    authState.generation !== expected.generation ||
    authState.accessToken.token !== rejectedToken
  ) {
    return;
  }
  authState.mode = "offline-cached";
}

async function _prepareAuthenticatedSession(
  options: Readonly<{
    hooks: Readonly<AuthLifecycleHooks>;
    userId: string;
    isCurrent: () => boolean;
  }>,
): Promise<void> {
  const { hooks, userId, isCurrent } = options;
  if (!hooks.onPrepareAuthenticatedSession) {
    return;
  }
  const normalizedUserId = userId.trim();
  if (normalizedUserId.length === 0) {
    throw new Error(
      "Authenticated session preparation failed: missing user id",
    );
  }
  await hooks.onPrepareAuthenticatedSession(normalizedUserId, isCurrent);
}

async function _notifyAuthenticated(
  options: Readonly<{
    hooks: Readonly<AuthLifecycleHooks>;
    data: Readonly<SupabaseTokenResponse>;
    isCurrent: () => boolean;
  }>,
): Promise<void> {
  const { hooks, data, isCurrent } = options;
  if (!hooks.onAuthenticated || !isCurrent()) {
    return;
  }
  // Best-effort: bootstrap failure must not fail sign-in or session refresh.
  try {
    await hooks.onAuthenticated(data.access_token, data.user.id, isCurrent);
  } catch (error) {
    console.error("[auth] onAuthenticated hook failed:", error);
  }
}

async function _persistSessionTokensOrRollback(
  options: Readonly<PersistOrRollbackOptions>,
): Promise<boolean> {
  const { context, hooks, data, expiresAt, isCurrent } = options;
  try {
    return await AuthSessionHelpers.persistSessionTokensToKeychain({
      keychain: context.keychain,
      queueState: context.sessionControl,
      data,
      expiresAt,
      isCurrent,
    });
  } catch (error) {
    if (isCurrent()) {
      try {
        await hooks.onSignedOut?.();
      } catch (cleanupError) {
        console.error("[auth] rollback onSignedOut failed:", cleanupError);
      }
    }
    throw error;
  }
}

async function _commitAuthenticatedSession(
  options: Readonly<CommitBaseOptions & { data: SupabaseTokenResponse }>,
): Promise<{ committed: boolean; accessToken: string; expiresAt: number }> {
  const { context, hooks, data, isCurrent } = options;
  const expiresAt = Date.now() + data.expires_in * 1000;
  const fail = { committed: false, accessToken: data.access_token, expiresAt };
  if (!isCurrent()) {
    return fail;
  }
  await _prepareAuthenticatedSession({ hooks, userId: data.user.id, isCurrent });
  if (!isCurrent()) {
    return fail;
  }
  await _notifyAuthenticated({ hooks, data, isCurrent });
  if (!isCurrent()) {
    return fail;
  }
  const persisted = await _persistSessionTokensOrRollback({
    context,
    hooks,
    data,
    expiresAt,
    isCurrent,
  });
  if (!persisted || !isCurrent()) {
    return fail;
  }
  context.authState.accessToken = { token: data.access_token, expiresAt };
  context.authState.user = { id: data.user.id, email: data.user.email };
  context.authState.mode = "online";
  return { committed: true, accessToken: data.access_token, expiresAt };
}

async function _restoreOfflineCachedSession(
  options: Readonly<CommitBaseOptions>,
): Promise<(typeof AuthContracts.getSession)["__response"]> {
  const { context, hooks, isCurrent } = options;
  const cached = await AuthSessionHelpers.readCachedSession({
    keychain: context.keychain,
    queueState: context.sessionControl,
    isCurrent,
  });
  if (cached === undefined || !isCurrent()) {
    return { session: null };
  }
  try {
    await hooks.onOfflineSessionRestored?.(cached.userId);
  } catch (error) {
    console.error("[auth] onOfflineSessionRestored hook failed:", error);
    return { session: null };
  }
  if (!isCurrent()) {
    return { session: null };
  }
  const { accessToken, accessTokenExpiresAt, userId, email } = cached;
  context.authState.accessToken = { token: accessToken, expiresAt: accessTokenExpiresAt };
  context.authState.user = { id: userId, email };
  context.authState.mode = "offline-cached";
  return {
    session: { userId, email, accessToken, accessTokenExpiresAt, mode: "offline-cached" },
  };
}

function _getRefreshableOwner(
  options: Readonly<{
    context: Readonly<AuthRefreshContext>;
    force: boolean;
    expectedOwner: Readonly<Owner> | undefined;
  }>,
): Owner | undefined {
  const { authState, sessionControl } = options.context;
  const { expectedOwner, force } = options;
  if (
    _isAuthTransitioning(sessionControl) ||
    authState.accessToken === null ||
    authState.user === null
  ) {
    return undefined;
  }
  if (
    expectedOwner !== undefined &&
    (authState.mode === null ||
      authState.user.id !== expectedOwner.userId ||
      authState.generation !== expectedOwner.generation)
  ) {
    return undefined;
  }
  const shouldRefresh =
    force ||
    authState.mode === "offline-cached" ||
    authState.accessToken.expiresAt <= Date.now() + ORDINARY_REFRESH_THRESHOLD_MS;
  return shouldRefresh
    ? { userId: authState.user.id, generation: authState.generation }
    : undefined;
}

function _isOwnerStillCurrent(options: Readonly<RefreshOwnerOptions>): boolean {
  const { authState, sessionControl } = options.context;
  return (
    !_isAuthTransitioning(sessionControl) &&
    authState.generation === options.owner.generation &&
    authState.user?.id === options.owner.userId &&
    authState.accessToken !== null
  );
}

async function _runSessionRefresh(
  options: Readonly<RefreshOwnerOptions & { hooks: Readonly<AuthLifecycleHooks> }>,
): Promise<(typeof AuthContracts.refreshIfNeeded)["__response"]> {
  const { context, hooks, owner } = options;
  const isCurrent = () => {
    return _isOwnerStillCurrent({ context, owner });
  };
  try {
    const exchanged = await AuthSessionHelpers.exchangeStoredRefreshToken({
      context,
      queueState: context.sessionControl,
      isCurrent,
    });
    if (
      isCurrent() &&
      exchanged.status === "ok" &&
      exchanged.data.user.id === owner.userId
    ) {
      const res = await _commitAuthenticatedSession({
        context,
        hooks,
        data: exchanged.data,
        isCurrent,
      });
      if (res.committed && isCurrent()) {
        return { refreshed: true };
      }
    }
  } catch {
    // Handled below by downgrading the active owner when still current.
  }
  if (isCurrent()) {
    context.authState.mode = "offline-cached";
  }
  return { refreshed: false };
}

async function _refreshSessionIfNeeded(
  options: Readonly<{
    context: Readonly<AuthRefreshContext>;
    hooks: Readonly<AuthLifecycleHooks>;
    force?: boolean;
    expectedOwner?: Readonly<Owner>;
  }>,
): Promise<(typeof AuthContracts.refreshIfNeeded)["__response"]> {
  const { context, hooks, force = false, expectedOwner } = options;
  const owner = _getRefreshableOwner({ context, force, expectedOwner });
  if (owner === undefined) {
    return { refreshed: false };
  }
  const { sessionControl } = context;
  const existing = sessionControl.inFlightRefresh;
  const sameFlight =
    existing !== undefined &&
    existing.owner.userId === owner.userId &&
    existing.owner.generation === owner.generation;
  const inFlight: InFlightRefresh = sameFlight
    ? existing
    : { owner, promise: _runSessionRefresh({ context, hooks, owner }) };
  if (!sameFlight && _isOwnerStillCurrent({ context, owner })) {
    sessionControl.inFlightRefresh = inFlight;
  }
  try {
    const result = await inFlight.promise;
    return {
      refreshed: result.refreshed && _isOwnerStillCurrent({ context, owner }),
    };
  } finally {
    if (!sameFlight && sessionControl.inFlightRefresh === inFlight) {
      sessionControl.inFlightRefresh = undefined;
    }
  }
}

/**
 * Authenticated session commit, offline restore, refresh, snapshot, and
 * suspension helpers used by `registerAuthHandlers`.
 */
export const AuthSessionCommitHelpers = {
  /** Reports whether sign-in, sign-out, or unresolved restore is in flight. */
  isAuthTransitioning: _isAuthTransitioning,
  /** Builds a non-secret `DesktopSession` snapshot from `authState`. */
  snapshotDesktopSession: _snapshotDesktopSession,
  /** Downgrades a matching published owner/token to `offline-cached`. */
  suspendDesktopSession: _suspendDesktopSession,
  /** Commits an authenticated session and returns commit outcome and token. */
  commitAuthenticatedSession: _commitAuthenticatedSession,
  /** Restores the cached offline session after invoking the offline hook. */
  restoreOfflineCachedSession: _restoreOfflineCachedSession,
  /** Refreshes an expiring, cached, or forced active session with fencing. */
  refreshSessionIfNeeded: _refreshSessionIfNeeded,
};
