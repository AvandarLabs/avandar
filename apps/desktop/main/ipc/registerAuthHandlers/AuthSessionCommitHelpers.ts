import { AuthSessionHelpers } from "./AuthSessionHelpers";
import type { AuthContracts } from "../../../../../shared/platform/ipc/contracts/AuthContracts";
import type { Session } from "../../../../../shared/platform/types/AuthProvider.types";
import type {
  AuthTransportContext,
  KeychainQueueState,
  SupabaseTokenResponse,
} from "./AuthSessionHelpers";

/**
 * Mutable desktop auth state updated when a session commits, restores, or
 * transitions between generations. Shared by `registerAuthHandlers`,
 * `AuthSessionCommitHelpers`, `AuthSessionRefreshHelpers`,
 * `registerServerApiHandlers`, and `BackgroundJobAuthHelpers`.
 */
export type MutableAuthState = {
  accessToken: { token: string; expiresAt: number } | null;
  user: { id: string; email: string } | null;
  mode: Session["mode"] | undefined;
  generation: number;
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

/**
 * Transport, auth state, and keychain queue needed by
 * `AuthSessionCommitHelpers` to commit or restore a desktop session.
 */
export type AuthCommitContext = AuthTransportContext & {
  authState: MutableAuthState;
  sessionControl: KeychainQueueState;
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
  // Best-effort: bootstrap failure must not fail sign-in or session refresh,
  // and the caller logs its own diagnostics.
  try {
    await hooks.onAuthenticated(data.access_token, data.user.id, isCurrent);
  } catch {
    console.error("[auth] onAuthenticated hook failed");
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
      } catch {
        console.error("[auth] rollback onSignedOut failed");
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
  const uncommitted = {
    committed: false,
    accessToken: data.access_token,
    expiresAt,
  };
  if (!isCurrent()) {
    return uncommitted;
  }
  await _prepareAuthenticatedSession({
    hooks,
    userId: data.user.id,
    isCurrent,
  });
  if (!isCurrent()) {
    return uncommitted;
  }
  await _notifyAuthenticated({ hooks, data, isCurrent });
  if (!isCurrent()) {
    return uncommitted;
  }
  const persisted = await _persistSessionTokensOrRollback({
    context,
    hooks,
    data,
    expiresAt,
    isCurrent,
  });
  if (!persisted || !isCurrent()) {
    return uncommitted;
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
  } catch {
    console.error("[auth] onOfflineSessionRestored hook failed");
    return { session: null };
  }
  if (!isCurrent()) {
    return { session: null };
  }
  const { accessToken, accessTokenExpiresAt, userId, email } = cached;
  context.authState.accessToken = {
    token: accessToken,
    expiresAt: accessTokenExpiresAt,
  };
  context.authState.user = { id: userId, email };
  context.authState.mode = "offline-cached";
  return {
    session: {
      userId,
      email,
      accessToken,
      accessTokenExpiresAt,
      mode: "offline-cached",
    },
  };
}

/**
 * Authenticated session commit and offline cached restore helpers used by
 * `registerAuthHandlers` and `AuthSessionRefreshHelpers`.
 */
export const AuthSessionCommitHelpers = {
  /**
   * Prepares, notifies, persists, and atomically publishes an online session
   * when still current, returning whether the commit landed plus token info.
   *
   * Called by `registerAuthHandlers` and `AuthSessionRefreshHelpers`.
   */
  commitAuthenticatedSession: _commitAuthenticatedSession,

  /**
   * Restores the cached offline session from the keychain after invoking
   * `onOfflineSessionRestored`, publishing `offline-cached` mode only when
   * still current.
   *
   * Called by `registerAuthHandlers` when the stored refresh token cannot be
   * exchanged online.
   */
  restoreOfflineCachedSession: _restoreOfflineCachedSession,
};
