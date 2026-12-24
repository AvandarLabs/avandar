import { AuthSessionHelpers } from "./AuthSessionHelpers";
import type { AuthContracts } from "../../../../../shared/platform/ipc/contracts/AuthContracts";
import type {
  AuthTransportContext,
  KeychainQueueState,
  SupabaseTokenResponse,
} from "./AuthSessionHelpers";

/** Minimal auth state surface updated when a session commits or restores. */
export type MutableAuthState = {
  accessToken: { token: string; expiresAt: number } | null;
  user: { id: string; email: string } | null;
};

/**
 * Optional lifecycle hooks invoked by desktop auth IPC handlers.
 *
 * `onPrepareAuthenticatedSession` runs before persistence and publication and
 * aborts the commit if it throws. `onAuthenticated` runs after preparation as
 * a best-effort refresh.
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

/** Session lifecycle control state checked by `refreshSessionIfNeeded`. */
export type AuthRefreshControl = KeychainQueueState & {
  generation: number;
  inFlightSignIn: Promise<unknown> | undefined;
  inFlightGetSession: Promise<unknown> | undefined;
  inFlightRefresh:
    | Promise<(typeof AuthContracts.refreshIfNeeded)["__response"]>
    | undefined;
  inFlightSignOut: Promise<unknown> | undefined;
};

/** Context required to refresh an expiring in-memory desktop session. */
export type AuthRefreshContext = AuthTransportContext & {
  authState: MutableAuthState;
  sessionControl: AuthRefreshControl;
};

type PersistOrRollbackOptions = {
  context: AuthCommitContext;
  hooks: AuthLifecycleHooks;
  data: SupabaseTokenResponse;
  expiresAt: number;
  isCurrent: () => boolean;
};

async function _prepareAuthenticatedSession(
  options: Readonly<{
    hooks: Readonly<AuthLifecycleHooks>;
    userId: string;
    isCurrent: () => boolean;
  }>,
): Promise<void> {
  if (!options.hooks.onPrepareAuthenticatedSession) {
    return;
  }
  const normalizedUserId = options.userId.trim();
  if (normalizedUserId.length === 0) {
    throw new Error(
      "Authenticated session preparation failed: missing user id",
    );
  }
  await options.hooks.onPrepareAuthenticatedSession(
    normalizedUserId,
    options.isCurrent,
  );
}

async function _notifyAuthenticated(
  options: Readonly<{
    hooks: Readonly<AuthLifecycleHooks>;
    accessToken: string;
    userId: string;
    isCurrent: () => boolean;
  }>,
): Promise<void> {
  if (!options.hooks.onAuthenticated || !options.isCurrent()) {
    return;
  }
  // Best-effort: a bootstrap failure must not fail sign-in or session refresh,
  // and the caller logs its own diagnostics.
  try {
    await options.hooks.onAuthenticated(
      options.accessToken,
      options.userId,
      options.isCurrent,
    );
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
    if (isCurrent() && hooks.onSignedOut) {
      try {
        await hooks.onSignedOut();
      } catch (cleanupError) {
        console.error("[auth] rollback onSignedOut failed:", cleanupError);
      }
    }
    throw error;
  }
}

async function _commitAuthenticatedSession(
  options: Readonly<{
    context: Readonly<AuthCommitContext>;
    hooks: Readonly<AuthLifecycleHooks>;
    data: SupabaseTokenResponse;
    isCurrent: () => boolean;
  }>,
): Promise<{ committed: boolean; accessToken: string; expiresAt: number }> {
  const { context, hooks, data, isCurrent } = options;
  const expiresAt = Date.now() + data.expires_in * 1000;
  if (!isCurrent()) {
    return { committed: false, accessToken: data.access_token, expiresAt };
  }
  await _prepareAuthenticatedSession({
    hooks,
    userId: data.user.id,
    isCurrent,
  });
  if (!isCurrent()) {
    return { committed: false, accessToken: data.access_token, expiresAt };
  }
  await _notifyAuthenticated({
    hooks,
    accessToken: data.access_token,
    userId: data.user.id,
    isCurrent,
  });
  const stillCurrent = await _persistSessionTokensOrRollback({
    context,
    hooks,
    data,
    expiresAt,
    isCurrent,
  });
  if (!stillCurrent || !isCurrent()) {
    return { committed: false, accessToken: data.access_token, expiresAt };
  }
  context.authState.accessToken = { token: data.access_token, expiresAt };
  context.authState.user = { id: data.user.id, email: data.user.email };
  return { committed: true, accessToken: data.access_token, expiresAt };
}

async function _restoreOfflineCachedSession(
  options: Readonly<{
    context: Readonly<AuthCommitContext>;
    hooks: Readonly<AuthLifecycleHooks>;
    isCurrent: () => boolean;
  }>,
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
  if (hooks.onOfflineSessionRestored) {
    try {
      await hooks.onOfflineSessionRestored(cached.userId);
    } catch (error) {
      console.error("[auth] onOfflineSessionRestored hook failed:", error);
      return { session: null };
    }
  }
  if (!isCurrent()) {
    return { session: null };
  }
  context.authState.accessToken = {
    token: cached.accessToken,
    expiresAt: cached.accessTokenExpiresAt,
  };
  context.authState.user = { id: cached.userId, email: cached.email };
  return {
    session: {
      userId: cached.userId,
      email: cached.email,
      accessToken: cached.accessToken,
      accessTokenExpiresAt: cached.accessTokenExpiresAt,
      mode: "offline-cached",
    },
  };
}

function _getRefreshableUserId(
  context: Readonly<AuthRefreshContext>,
): string | undefined {
  const { authState, sessionControl } = context;
  if (
    sessionControl.inFlightSignIn !== undefined ||
    sessionControl.inFlightGetSession !== undefined ||
    sessionControl.inFlightSignOut !== undefined ||
    authState.accessToken === null ||
    authState.user === null
  ) {
    return undefined;
  }
  const oneMinute = 60_000;
  return authState.accessToken.expiresAt <= Date.now() + oneMinute
    ? authState.user.id
    : undefined;
}

async function _runSessionRefresh(
  options: Readonly<{
    context: Readonly<AuthRefreshContext>;
    hooks: Readonly<AuthLifecycleHooks>;
  }>,
): Promise<(typeof AuthContracts.refreshIfNeeded)["__response"]> {
  const { context, hooks } = options;
  const expectedUserId = _getRefreshableUserId(context);
  if (expectedUserId === undefined) {
    return { refreshed: false };
  }
  const { sessionControl } = context;
  const generation = sessionControl.generation;
  const isCurrent = () => {
    return sessionControl.generation === generation;
  };
  const exchanged = await AuthSessionHelpers.exchangeStoredRefreshToken({
    context,
    queueState: sessionControl,
    isCurrent,
  });
  if (
    exchanged.status !== "ok" ||
    !isCurrent() ||
    exchanged.data.user.id !== expectedUserId
  ) {
    return { refreshed: false };
  }
  const result = await _commitAuthenticatedSession({
    context,
    hooks,
    data: exchanged.data,
    isCurrent,
  });
  return { refreshed: result.committed };
}

async function _refreshSessionIfNeeded(
  options: Readonly<{
    context: Readonly<AuthRefreshContext>;
    hooks: Readonly<AuthLifecycleHooks>;
  }>,
): Promise<(typeof AuthContracts.refreshIfNeeded)["__response"]> {
  const { sessionControl } = options.context;
  if (sessionControl.inFlightRefresh !== undefined) {
    return sessionControl.inFlightRefresh;
  }
  const refreshPromise = _runSessionRefresh(options);
  sessionControl.inFlightRefresh = refreshPromise;
  try {
    return await refreshPromise;
  } finally {
    if (sessionControl.inFlightRefresh === refreshPromise) {
      sessionControl.inFlightRefresh = undefined;
    }
  }
}

/**
 * Authenticated session commit, offline restore, and refresh helpers used by
 * `registerAuthHandlers` after a successful token exchange or cached fallback.
 */
export const AuthSessionCommitHelpers = {
  /**
   * Commits an authenticated session and returns whether the commit landed
   * plus the access token and expiry.
   *
   * Called by `registerAuthHandlers` after sign-in and online session lookup.
   */
  commitAuthenticatedSession: _commitAuthenticatedSession,

  /**
   * Restores the cached offline session from the keychain when online refresh
   * fails, invoking `onOfflineSessionRestored` before publishing `authState`.
   *
   * Called by `registerAuthHandlers` when the stored refresh token cannot be
   * exchanged.
   */
  restoreOfflineCachedSession: _restoreOfflineCachedSession,

  /**
   * Refreshes an expiring active session when no auth transition is in flight,
   * checking session generation and user identity before persisting or mutating
   * `authState`. Runs authenticated session preparation and refresh hooks
   * so offline recovery also reconciles the location mirror.
   *
   * Called by `registerAuthHandlers` for `auth.refreshIfNeeded`.
   */
  refreshSessionIfNeeded: _refreshSessionIfNeeded,
};
