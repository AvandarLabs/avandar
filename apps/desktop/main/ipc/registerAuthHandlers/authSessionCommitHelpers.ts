/*
 * Authenticated session commit and offline-session restore helpers shared by
 * registerAuthHandlers.
 */

import {
  persistSessionTokensToKeychain,
  readCachedSession,
} from "./authSessionHelpers";
import type { AuthContracts } from "../../../../../shared/platform/ipc/contracts/AuthContracts";
import type {
  AuthTransportContext,
  KeychainQueueState,
  SupabaseTokenResponse,
} from "./authSessionHelpers";

/** Minimal auth state surface updated when a session commits or restores. */
export type MutableAuthState = {
  accessToken: { token: string; expiresAt: number } | null;
  user: { id: string; email: string } | null;
};

/** Optional lifecycle hooks invoked by desktop auth IPC handlers. */
export type AuthLifecycleHooks = {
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
  } catch (err) {
    console.error("[auth] onAuthenticated hook failed:", err);
  }
}

/**
 * Runs `onAuthenticated`, persists rotated tokens through the serialized
 * keychain queue (rolling back local location state via `onSignedOut` if
 * keychain persistence throws), and publishes `authState` only if still
 * current.
 */
export async function commitAuthenticatedSession(
  options: Readonly<{
    context: Readonly<AuthCommitContext>;
    hooks: Readonly<AuthLifecycleHooks>;
    data: SupabaseTokenResponse;
    isCurrent: () => boolean;
  }>,
): Promise<{ committed: boolean; accessToken: string; expiresAt: number }> {
  const { context, hooks, data, isCurrent } = options;
  const expiresAt = Date.now() + data.expires_in * 1000;
  await _notifyAuthenticated({
    hooks,
    accessToken: data.access_token,
    userId: data.user.id,
    isCurrent,
  });
  let stillCurrent = false;
  try {
    stillCurrent = await persistSessionTokensToKeychain({
      keychain: context.keychain,
      queueState: context.sessionControl,
      data,
      expiresAt,
      isCurrent,
    });
  } catch (err) {
    if (isCurrent() && hooks.onSignedOut) {
      try {
        await hooks.onSignedOut();
      } catch (cleanupErr) {
        console.error("[auth] rollback onSignedOut failed:", cleanupErr);
      }
    }
    throw err;
  }
  if (!stillCurrent) {
    return { committed: false, accessToken: data.access_token, expiresAt };
  }
  context.authState.accessToken = { token: data.access_token, expiresAt };
  context.authState.user = { id: data.user.id, email: data.user.email };
  return { committed: true, accessToken: data.access_token, expiresAt };
}

/**
 * Restores the cached offline session from the keychain when online refresh
 * fails, invoking `onOfflineSessionRestored` before publishing `authState`.
 */
export async function restoreOfflineCachedSession(
  options: Readonly<{
    context: Readonly<AuthCommitContext>;
    hooks: Readonly<AuthLifecycleHooks>;
    isCurrent: () => boolean;
  }>,
): Promise<(typeof AuthContracts.getSession)["__response"]> {
  const { context, hooks, isCurrent } = options;
  const cached = await readCachedSession({
    keychain: context.keychain,
    queueState: context.sessionControl,
    isCurrent,
  });
  if (cached === null || !isCurrent()) {
    return { session: null };
  }
  if (hooks.onOfflineSessionRestored) {
    try {
      await hooks.onOfflineSessionRestored(cached.userId);
    } catch (err) {
      console.error("[auth] onOfflineSessionRestored hook failed:", err);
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
