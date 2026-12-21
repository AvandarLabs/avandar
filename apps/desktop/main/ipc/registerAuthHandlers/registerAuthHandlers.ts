import { AuthContracts } from "../../../../../shared/platform/ipc/contracts/AuthContracts";
import {
  CACHED_SESSION_ACCOUNT,
  exchangeForSession,
  exchangeStoredRefreshToken,
  KEYCHAIN_SERVICE,
  persistSessionTokensToKeychain,
  readCachedSession,
  REFRESH_TOKEN_ACCOUNT,
} from "./authSessionHelpers";
import type { Keychain } from "../../services/createKeychain/createKeychain";
import type { IpcServer } from "../createIpcServer/createIpcServer";
import type {
  AuthFetch,
  AuthTransportContext,
  SupabaseTokenResponse,
} from "./authSessionHelpers";

/**
 * Mutable Bun-main auth state shared between the auth IPC handler and
 * the server-api IPC handler. The Supabase access token never leaves
 * this process via persistence: only the refresh token is written to
 * the keychain, and only the (short-lived) access token crosses IPC.
 *
 * Construct one of these at boot via {@link createAuthState} and pass
 * the same instance into both `registerAuthHandlers` and
 * `registerServerApiHandlers`.
 */
export type AuthState = {
  accessToken: { token: string; expiresAt: number } | null;
  user: { id: string; email: string } | null;
};

/**
 * Creates a fresh {@link AuthState} object for the desktop boot. The
 * object is mutated in place by the auth IPC handlers; consumers (e.g.
 * the server-api handler) read whichever fields they need at request
 * time.
 */
export function createAuthState(): AuthState {
  return { accessToken: null, user: null };
}

type AuthSessionControl = {
  generation: number;
  inFlightGetSession: Promise<
    (typeof AuthContracts.getSession)["__response"]
  > | null;
};

type AuthHandlerContext = AuthTransportContext & {
  authState: AuthState;
  sessionControl: AuthSessionControl;
};

type AuthHooks = {
  onAuthenticated?: (
    accessToken: string,
    userId: string,
    isCurrent: () => boolean,
  ) => Promise<void> | void;
  onSignedOut?: () => Promise<void> | void;
};

type OnlineSessionResponseFields = Omit<
  NonNullable<(typeof AuthContracts.getSession)["__response"]["session"]>,
  "mode"
>;

function _advanceGeneration(context: Readonly<AuthHandlerContext>): {
  isCurrent: () => boolean;
} {
  context.sessionControl.generation += 1;
  const generation = context.sessionControl.generation;
  return {
    isCurrent: () => {
      return context.sessionControl.generation === generation;
    },
  };
}

function _buildOnlineSessionResponse(
  options: Readonly<OnlineSessionResponseFields>,
): (typeof AuthContracts.getSession)["__response"] {
  return { session: { ...options, mode: "online" } };
}

async function _notifyAuthenticated(
  options: Readonly<{
    hooks: Readonly<AuthHooks>;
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

async function _commitAuthenticatedSession(
  options: Readonly<{
    context: Readonly<AuthHandlerContext>;
    hooks: Readonly<AuthHooks>;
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
  const stillCurrent = await persistSessionTokensToKeychain({
    keychain: context.keychain,
    data,
    expiresAt,
    isCurrent,
  });
  if (!stillCurrent) {
    return { committed: false, accessToken: data.access_token, expiresAt };
  }
  context.authState.accessToken = { token: data.access_token, expiresAt };
  context.authState.user = { id: data.user.id, email: data.user.email };
  return { committed: true, accessToken: data.access_token, expiresAt };
}

async function _signInWithPassword(
  options: Readonly<{
    context: Readonly<AuthHandlerContext>;
    hooks: Readonly<AuthHooks>;
    request: Readonly<{ email: string; password: string }>;
  }>,
): Promise<(typeof AuthContracts.signIn)["__response"]> {
  const { context, hooks, request } = options;
  const { isCurrent } = _advanceGeneration(context);
  context.sessionControl.inFlightGetSession = null;
  const data = await exchangeForSession({
    context,
    grantType: "password",
    body: { email: request.email, password: request.password },
  });
  if (data === null) {
    throw new Error("Sign-in failed");
  }
  const { accessToken, expiresAt } = await _commitAuthenticatedSession({
    context,
    hooks,
    data,
    isCurrent,
  });
  return {
    userId: data.user.id,
    email: data.user.email,
    accessToken,
    accessTokenExpiresAt: expiresAt,
  };
}

async function _restoreOfflineCachedSession(
  options: Readonly<{
    context: Readonly<AuthHandlerContext>;
    isCurrent: () => boolean;
  }>,
): Promise<(typeof AuthContracts.getSession)["__response"]> {
  const { context, isCurrent } = options;
  const cached = await readCachedSession(context.keychain);
  if (cached === null || !isCurrent()) {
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

async function _runDesktopSessionLookup(
  options: Readonly<{
    context: Readonly<AuthHandlerContext>;
    hooks: Readonly<AuthHooks>;
  }>,
): Promise<(typeof AuthContracts.getSession)["__response"]> {
  const { context, hooks } = options;
  const { isCurrent } = _advanceGeneration(context);
  const exchanged = await exchangeStoredRefreshToken(context);
  if (!isCurrent() || exchanged.status === "missing") {
    return { session: null };
  }
  if (exchanged.status === "failed") {
    return _restoreOfflineCachedSession({ context, isCurrent });
  }
  const result = await _commitAuthenticatedSession({
    context,
    hooks,
    data: exchanged.data,
    isCurrent,
  });
  if (!result.committed) {
    return { session: null };
  }
  return _buildOnlineSessionResponse({
    userId: exchanged.data.user.id,
    email: exchanged.data.user.email,
    accessToken: result.accessToken,
    accessTokenExpiresAt: result.expiresAt,
  });
}

async function _getDesktopSession(
  options: Readonly<{
    context: Readonly<AuthHandlerContext>;
    hooks: Readonly<AuthHooks>;
  }>,
): Promise<(typeof AuthContracts.getSession)["__response"]> {
  const { context, hooks } = options;
  if (context.authState.accessToken && context.authState.user) {
    return _buildOnlineSessionResponse({
      userId: context.authState.user.id,
      email: context.authState.user.email,
      accessToken: context.authState.accessToken.token,
      accessTokenExpiresAt: context.authState.accessToken.expiresAt,
    });
  }
  if (context.sessionControl.inFlightGetSession !== null) {
    return context.sessionControl.inFlightGetSession;
  }
  const lookupPromise = _runDesktopSessionLookup({ context, hooks });
  context.sessionControl.inFlightGetSession = lookupPromise;
  try {
    return await lookupPromise;
  } finally {
    if (context.sessionControl.inFlightGetSession === lookupPromise) {
      context.sessionControl.inFlightGetSession = null;
    }
  }
}

async function _refreshSessionIfNeeded(
  context: Readonly<AuthHandlerContext>,
): Promise<(typeof AuthContracts.refreshIfNeeded)["__response"]> {
  const oneMinute = 60_000;
  if (
    context.authState.accessToken !== null &&
    context.authState.accessToken.expiresAt > Date.now() + oneMinute
  ) {
    return { refreshed: false };
  }
  const generation = context.sessionControl.generation;
  const isCurrent = () => {
    return context.sessionControl.generation === generation;
  };
  const exchanged = await exchangeStoredRefreshToken(context);
  if (exchanged.status !== "ok" || !isCurrent()) {
    return { refreshed: false };
  }
  const expiresAt = Date.now() + exchanged.data.expires_in * 1000;
  const stillCurrent = await persistSessionTokensToKeychain({
    keychain: context.keychain,
    data: exchanged.data,
    expiresAt,
    isCurrent,
  });
  if (!stillCurrent) {
    return { refreshed: false };
  }
  context.authState.accessToken = {
    token: exchanged.data.access_token,
    expiresAt,
  };
  context.authState.user = {
    id: exchanged.data.user.id,
    email: exchanged.data.user.email,
  };
  return { refreshed: true };
}

/**
 * Wires `auth.*` IPC handlers (`signIn`, `signOut`, `getSession`,
 * `refreshIfNeeded`) into `server`, keeping refresh tokens in the keychain and
 * access tokens in memory.
 *
 * `onAuthenticated` fires after `signIn` and after an online token refresh in
 * `getSession`, receiving an `isCurrent` guard so stale in-flight work cannot
 * commit over a newer session or sign-out. `onSignedOut` runs during `signOut`
 * before the reply resolves.
 */
export function registerAuthHandlers(
  server: IpcServer,
  keychain: Keychain,
  authState: AuthState,
  hooks: Readonly<AuthHooks> = {},
  overrides: Readonly<{
    supabaseUrl?: string;
    supabaseAnonKey?: string;
    fetchFn?: AuthFetch;
  }> = {},
): void {
  const context: AuthHandlerContext = {
    supabaseUrl:
      overrides.supabaseUrl ?? process.env.VITE_SUPABASE_API_URL ?? "",
    supabaseAnonKey:
      overrides.supabaseAnonKey ?? process.env.VITE_SUPABASE_ANON_KEY ?? "",
    keychain,
    authState,
    fetchFn: overrides.fetchFn ?? fetch,
    sessionControl: { generation: 0, inFlightGetSession: null },
  };

  server.handle(AuthContracts.signIn, (request) => {
    return _signInWithPassword({ context, hooks, request });
  });

  server.handle(AuthContracts.signOut, async () => {
    context.sessionControl.generation += 1;
    context.sessionControl.inFlightGetSession = null;
    authState.accessToken = null;
    authState.user = null;
    await keychain.delete(KEYCHAIN_SERVICE, REFRESH_TOKEN_ACCOUNT);
    await keychain.delete(KEYCHAIN_SERVICE, CACHED_SESSION_ACCOUNT);
    await hooks.onSignedOut?.();
    return { ok: true as const };
  });

  server.handle(AuthContracts.getSession, () => {
    return _getDesktopSession({ context, hooks });
  });

  server.handle(AuthContracts.refreshIfNeeded, () => {
    return _refreshSessionIfNeeded(context);
  });
}
