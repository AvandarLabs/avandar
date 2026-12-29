import { match } from "ts-pattern";
import { AuthContracts } from "../../../../../shared/platform/ipc/contracts/AuthContracts";
import { AuthSessionCommitHelpers } from "./AuthSessionCommitHelpers";
import { AuthSessionHelpers } from "./AuthSessionHelpers";
import type { Keychain } from "../../services/createKeychain/createKeychain";
import type { IpcServer } from "../createIpcServer/createIpcServer";
import type { AuthLifecycleHooks } from "./AuthSessionCommitHelpers";
import type {
  AuthFetch,
  AuthTransportContext,
  KeychainQueueState,
} from "./AuthSessionHelpers";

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
  inFlightRefresh:
    | Promise<(typeof AuthContracts.refreshIfNeeded)["__response"]>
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

/**
 * IPC server, keychain, auth state, lifecycle hooks, and optional
 * Supabase transport overrides needed to register desktop auth handlers.
 */
export type RegisterAuthHandlersOptions = {
  server: IpcServer;
  keychain: Keychain;
  authState: AuthState;
  hooks?: Readonly<AuthLifecycleHooks>;
  overrides?: Readonly<{
    supabaseUrl?: string;
    supabaseAnonKey?: string;
    fetchFn?: AuthFetch;
  }>;
};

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

type RunSignInOptions = {
  context: Readonly<AuthHandlerContext>;
  hooks: Readonly<AuthLifecycleHooks>;
  request: Readonly<{ email: string; password: string }>;
  priorSignOut:
    | Promise<(typeof AuthContracts.signOut)["__response"]>
    | undefined;
  isCurrent: () => boolean;
};

async function _runSignIn(
  options: Readonly<RunSignInOptions>,
): Promise<(typeof AuthContracts.signIn)["__response"]> {
  const { context, hooks, request, priorSignOut, isCurrent } = options;
  const data = await AuthSessionHelpers.exchangeForSession({
    context,
    grantType: "password",
    body: { email: request.email, password: request.password },
  });
  if (data === undefined) {
    throw new Error("Sign-in failed");
  }
  await priorSignOut?.catch(() => {
    return undefined;
  });
  if (!isCurrent()) {
    throw new Error("Sign-in superseded");
  }
  context.authState.accessToken = null;
  context.authState.user = null;
  const result = await AuthSessionCommitHelpers.commitAuthenticatedSession({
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
  context.sessionControl.inFlightRefresh = undefined;
  const priorSignOut = context.sessionControl.inFlightSignOut;
  const signInPromise = _runSignIn({
    context,
    hooks,
    request,
    priorSignOut,
    isCurrent,
  });
  context.sessionControl.inFlightSignIn = signInPromise;
  try {
    return await signInPromise;
  } finally {
    if (context.sessionControl.inFlightSignIn === signInPromise) {
      context.sessionControl.inFlightSignIn = undefined;
    }
  }
}

async function _commitOkDesktopSession(
  options: Readonly<{
    context: Readonly<AuthHandlerContext>;
    hooks: Readonly<AuthLifecycleHooks>;
    data: Parameters<
      typeof AuthSessionCommitHelpers.commitAuthenticatedSession
    >[0]["data"];
    isCurrent: () => boolean;
  }>,
): Promise<(typeof AuthContracts.getSession)["__response"]> {
  const { context, hooks, data, isCurrent } = options;
  const result = await AuthSessionCommitHelpers.commitAuthenticatedSession({
    context,
    hooks,
    data,
    isCurrent,
  });
  if (!result.committed) {
    return { session: null };
  }
  return _buildOnlineSessionResponse({
    userId: data.user.id,
    email: data.user.email,
    accessToken: result.accessToken,
    accessTokenExpiresAt: result.expiresAt,
  });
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
  const exchanged = await AuthSessionHelpers.exchangeStoredRefreshToken({
    context,
    queueState: context.sessionControl,
    isCurrent,
  });
  if (!isCurrent()) {
    return { session: null };
  }
  return match(exchanged)
    .with({ status: "missing" }, () => {
      return { session: null };
    })
    .with({ status: "failed" }, () => {
      return AuthSessionCommitHelpers.restoreOfflineCachedSession({
        context,
        hooks,
        isCurrent,
      });
    })
    .with({ status: "ok" }, ({ data }) => {
      return _commitOkDesktopSession({ context, hooks, data, isCurrent });
    })
    .exhaustive();
}

async function _getDesktopSession(
  options: Readonly<{
    context: Readonly<AuthHandlerContext>;
    hooks: Readonly<AuthLifecycleHooks>;
  }>,
): Promise<(typeof AuthContracts.getSession)["__response"]> {
  const { context, hooks } = options;
  // A transition can start in the same turn that the wait resolves.
  do {
    const pending =
      context.sessionControl.inFlightSignOut ??
      context.sessionControl.inFlightSignIn;
    await pending?.catch(() => {
      return undefined;
    });
  } while (
    context.sessionControl.inFlightSignIn !== undefined ||
    context.sessionControl.inFlightSignOut !== undefined
  );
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

async function _executeSignOut(
  options: Readonly<{
    priorSignOut:
      | Promise<(typeof AuthContracts.signOut)["__response"]>
      | undefined;
    hooks: Readonly<AuthLifecycleHooks>;
    deleteOutcome: Promise<unknown>;
  }>,
): Promise<(typeof AuthContracts.signOut)["__response"]> {
  const { priorSignOut, hooks, deleteOutcome } = options;
  let firstError: unknown;
  await priorSignOut?.catch(() => {
    return undefined;
  });
  if (hooks.onSignedOut) {
    try {
      await hooks.onSignedOut();
    } catch (error) {
      firstError = error;
    }
  }
  const deleteError = await deleteOutcome;
  if (firstError === undefined && deleteError !== undefined) {
    firstError = deleteError;
  }
  if (firstError !== undefined) {
    throw firstError;
  }
  return { ok: true as const };
}

async function _signOut(
  options: Readonly<{
    context: Readonly<AuthHandlerContext>;
    hooks: Readonly<AuthLifecycleHooks>;
  }>,
): Promise<(typeof AuthContracts.signOut)["__response"]> {
  const { context, hooks } = options;
  _advanceGeneration(context);
  context.sessionControl.inFlightGetSession = undefined;
  context.sessionControl.inFlightRefresh = undefined;
  context.sessionControl.inFlightSignIn = undefined;
  context.authState.accessToken = null;
  context.authState.user = null;
  const priorSignOut = context.sessionControl.inFlightSignOut;
  const deleteOutcome = AuthSessionHelpers.deleteSessionTokensFromKeychain({
    keychain: context.keychain,
    queueState: context.sessionControl,
  }).then(
    () => {
      return undefined;
    },
    (error: unknown) => {
      return error;
    },
  );
  const signOutPromise = _executeSignOut({
    priorSignOut,
    hooks,
    deleteOutcome,
  });
  context.sessionControl.inFlightSignOut = signOutPromise;
  try {
    return await signOutPromise;
  } finally {
    if (context.sessionControl.inFlightSignOut === signOutPromise) {
      context.sessionControl.inFlightSignOut = undefined;
    }
  }
}

/**
 * Wires `auth.*` IPC handlers (`signIn`, `signOut`, `getSession`,
 * `refreshIfNeeded`) into `server`, keeping refresh tokens in the keychain and
 * access tokens in memory.
 *
 * `onPrepareAuthenticatedSession` gates sign-in and all online session
 * commits before best-effort `onAuthenticated`, keychain writes, and
 * publication.
 * `onOfflineSessionRestored` runs on cached fallback. `onSignedOut` runs on
 * sign-out and keychain write rollback.
 */
export function registerAuthHandlers(
  options: Readonly<RegisterAuthHandlersOptions>,
): void {
  const { server, keychain, authState, hooks = {}, overrides = {} } = options;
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
      inFlightRefresh: undefined,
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
    return AuthSessionCommitHelpers.refreshSessionIfNeeded({ context, hooks });
  });
}
