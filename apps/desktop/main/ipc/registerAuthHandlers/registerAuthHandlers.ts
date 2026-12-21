import { AuthContracts } from "../../../../../shared/platform/ipc/contracts/AuthContracts";
import {
  commitAuthenticatedSession,
  restoreOfflineCachedSession,
} from "./authSessionCommitHelpers";
import {
  deleteSessionTokensFromKeychain,
  exchangeForSession,
  exchangeStoredRefreshToken,
  persistSessionTokensToKeychain,
} from "./authSessionHelpers";
import type { Keychain } from "../../services/createKeychain/createKeychain";
import type { IpcServer } from "../createIpcServer/createIpcServer";
import type { AuthLifecycleHooks } from "./authSessionCommitHelpers";
import type {
  AuthFetch,
  AuthTransportContext,
  KeychainQueueState,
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

type AuthSessionControl = KeychainQueueState & {
  generation: number;
  inFlightSignIn:
    | Promise<(typeof AuthContracts.signIn)["__response"]>
    | undefined;
  inFlightGetSession:
    | Promise<(typeof AuthContracts.getSession)["__response"]>
    | undefined;
  inFlightSignOut:
    | Promise<(typeof AuthContracts.signOut)["__response"]>
    | undefined;
};

type AuthHandlerContext = AuthTransportContext & {
  authState: AuthState;
  sessionControl: AuthSessionControl;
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

async function _waitForAuthTransitions(
  sessionControl: Readonly<AuthSessionControl>,
): Promise<void> {
  const pending =
    sessionControl.inFlightSignOut ?? sessionControl.inFlightSignIn;
  if (pending === undefined) {
    return;
  }
  await pending.catch(() => {
    return undefined;
  });
  await _waitForAuthTransitions(sessionControl);
}

async function _runSignIn(
  options: Readonly<{
    context: Readonly<AuthHandlerContext>;
    hooks: Readonly<AuthLifecycleHooks>;
    request: Readonly<{ email: string; password: string }>;
    isCurrent: () => boolean;
  }>,
): Promise<(typeof AuthContracts.signIn)["__response"]> {
  const { context, hooks, request, isCurrent } = options;
  const data = await exchangeForSession({
    context,
    grantType: "password",
    body: { email: request.email, password: request.password },
  });
  if (data === null) {
    throw new Error("Sign-in failed");
  }
  if (!isCurrent()) {
    throw new Error("Sign-in superseded");
  }
  context.authState.accessToken = null;
  context.authState.user = null;
  const result = await commitAuthenticatedSession({
    context,
    hooks,
    data,
    isCurrent,
  });
  if (!result.committed) {
    throw new Error("Sign-in superseded");
  }
  return {
    userId: data.user.id,
    email: data.user.email,
    accessToken: result.accessToken,
    accessTokenExpiresAt: result.expiresAt,
  };
}

async function _signInWithPassword(
  options: Readonly<{
    context: Readonly<AuthHandlerContext>;
    hooks: Readonly<AuthLifecycleHooks>;
    request: Readonly<{ email: string; password: string }>;
  }>,
): Promise<(typeof AuthContracts.signIn)["__response"]> {
  const { context, hooks, request } = options;
  const { isCurrent } = _advanceGeneration(context);
  context.sessionControl.inFlightGetSession = undefined;
  const signInPromise = _runSignIn({ context, hooks, request, isCurrent });
  context.sessionControl.inFlightSignIn = signInPromise;
  try {
    return await signInPromise;
  } finally {
    if (context.sessionControl.inFlightSignIn === signInPromise) {
      context.sessionControl.inFlightSignIn = undefined;
    }
  }
}

async function _runDesktopSessionLookup(
  options: Readonly<{
    context: Readonly<AuthHandlerContext>;
    hooks: Readonly<AuthLifecycleHooks>;
  }>,
): Promise<(typeof AuthContracts.getSession)["__response"]> {
  const { context, hooks } = options;
  const generation = context.sessionControl.generation;
  const isCurrent = () => {
    return context.sessionControl.generation === generation;
  };
  const exchanged = await exchangeStoredRefreshToken({
    context,
    queueState: context.sessionControl,
    isCurrent,
  });
  if (!isCurrent() || exchanged.status === "missing") {
    return { session: null };
  }
  if (exchanged.status === "failed") {
    return restoreOfflineCachedSession({ context, hooks, isCurrent });
  }
  const result = await commitAuthenticatedSession({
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
    hooks: Readonly<AuthLifecycleHooks>;
  }>,
): Promise<(typeof AuthContracts.getSession)["__response"]> {
  const { context, hooks } = options;
  await _waitForAuthTransitions(context.sessionControl);
  if (context.authState.accessToken && context.authState.user) {
    return _buildOnlineSessionResponse({
      userId: context.authState.user.id,
      email: context.authState.user.email,
      accessToken: context.authState.accessToken.token,
      accessTokenExpiresAt: context.authState.accessToken.expiresAt,
    });
  }
  if (context.sessionControl.inFlightGetSession !== undefined) {
    return context.sessionControl.inFlightGetSession;
  }
  const lookupPromise = _runDesktopSessionLookup({ context, hooks });
  context.sessionControl.inFlightGetSession = lookupPromise;
  try {
    return await lookupPromise;
  } finally {
    if (context.sessionControl.inFlightGetSession === lookupPromise) {
      context.sessionControl.inFlightGetSession = undefined;
    }
  }
}

async function _signOut(
  options: Readonly<{
    context: Readonly<AuthHandlerContext>;
    hooks: Readonly<AuthLifecycleHooks>;
  }>,
): Promise<(typeof AuthContracts.signOut)["__response"]> {
  const { context, hooks } = options;
  const { isCurrent } = _advanceGeneration(context);
  context.sessionControl.inFlightGetSession = undefined;
  context.authState.accessToken = null;
  context.authState.user = null;
  const signOutPromise = (async () => {
    if (isCurrent()) {
      await hooks.onSignedOut?.();
    }
    await deleteSessionTokensFromKeychain({
      keychain: context.keychain,
      queueState: context.sessionControl,
      isCurrent,
    });
    return { ok: true as const };
  })();
  context.sessionControl.inFlightSignOut = signOutPromise;
  try {
    return await signOutPromise;
  } finally {
    if (context.sessionControl.inFlightSignOut === signOutPromise) {
      context.sessionControl.inFlightSignOut = undefined;
    }
  }
}

function _getRefreshableUserId(
  context: Readonly<AuthHandlerContext>,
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

async function _refreshSessionIfNeeded(
  context: Readonly<AuthHandlerContext>,
): Promise<(typeof AuthContracts.refreshIfNeeded)["__response"]> {
  const expectedUserId = _getRefreshableUserId(context);
  if (expectedUserId === undefined) {
    return { refreshed: false };
  }
  const { authState, sessionControl } = context;
  const generation = sessionControl.generation;
  const isCurrent = () => {
    return sessionControl.generation === generation;
  };
  const exchanged = await exchangeStoredRefreshToken({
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
  const expiresAt = Date.now() + exchanged.data.expires_in * 1000;
  const stillCurrent = await persistSessionTokensToKeychain({
    keychain: context.keychain,
    queueState: sessionControl,
    data: exchanged.data,
    expiresAt,
    isCurrent,
  });
  if (!stillCurrent) {
    return { refreshed: false };
  }
  authState.accessToken = { token: exchanged.data.access_token, expiresAt };
  authState.user = {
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
 * `getSession` with an `isCurrent` guard. `onOfflineSessionRestored` fires on
 * offline cached fallback. `onSignedOut` runs during `signOut` and on keychain
 * write rollback.
 */
export function registerAuthHandlers(
  server: IpcServer,
  keychain: Keychain,
  authState: AuthState,
  hooks: Readonly<AuthLifecycleHooks> = {},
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
    sessionControl: {
      generation: 0,
      inFlightSignIn: undefined,
      inFlightGetSession: undefined,
      inFlightSignOut: undefined,
      keychainQueue: Promise.resolve(),
    },
  };

  server.handle(AuthContracts.signIn, (request) => {
    return _signInWithPassword({ context, hooks, request });
  });
  server.handle(AuthContracts.signOut, () => {
    return _signOut({ context, hooks });
  });
  server.handle(AuthContracts.getSession, () => {
    return _getDesktopSession({ context, hooks });
  });
  server.handle(AuthContracts.refreshIfNeeded, () => {
    return _refreshSessionIfNeeded(context);
  });
}
