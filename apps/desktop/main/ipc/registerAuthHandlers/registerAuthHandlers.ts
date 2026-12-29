import { match } from "ts-pattern";
import { AuthContracts } from "../../../../../shared/platform/ipc/contracts/AuthContracts";
import { AuthSessionCommitHelpers } from "./AuthSessionCommitHelpers";
import { AuthSessionHelpers } from "./AuthSessionHelpers";
import type {
  DesktopSession,
  Owner,
} from "../../../../../shared/platform/ipc/contracts/BackgroundJobContracts";
import type { Keychain } from "../../services/createKeychain/createKeychain";
import type { IpcServer } from "../createIpcServer/createIpcServer";
import type {
  AuthLifecycleHooks,
  AuthRefreshContext,
  AuthRefreshControl,
  MutableAuthState,
} from "./AuthSessionCommitHelpers";
import type { AuthFetch } from "./AuthSessionHelpers";

/** Mutable Bun-main auth state shared by auth and server-api handlers. */
export type AuthState = MutableAuthState;

/** Main-process job auth gate returned by `registerAuthHandlers`. */
export type JobAuth = {
  /** Returns the current non-secret desktop session snapshot. */
  snapshot: () => DesktopSession;
  /** Forces an online refresh for `expected` when still active and current. */
  refresh: (expected: Readonly<Owner>) => Promise<boolean>;
  /** Marks the active session `offline-cached` if owner and token match. */
  suspend: (expected: Readonly<Owner>, rejectedToken: string) => void;
};

/** Creates a fresh {@link AuthState} for desktop boot. */
export function createAuthState(): AuthState {
  return { accessToken: null, user: null, mode: null, generation: 0 };
}

/** Dependencies and hooks needed to register desktop auth IPC handlers. */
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

type AuthHandlerInvocation = {
  context: Readonly<AuthRefreshContext>;
  hooks: Readonly<AuthLifecycleHooks>;
};

type RunSignInOptions = AuthHandlerInvocation & {
  request: Readonly<{ email: string; password: string }>;
  priorSignOut: Promise<unknown> | undefined;
  isCurrent: () => boolean;
};

function _clearPending(
  options: Readonly<{ control: AuthRefreshControl; token: object | undefined }>,
): void {
  const { control, token } = options;
  if (token !== undefined && control.pendingTransition === token) {
    control.pendingTransition = undefined;
  }
}

function _beginAuthTransition(context: Readonly<AuthRefreshContext>): {
  isCurrent: () => boolean;
} {
  const { authState, sessionControl } = context;
  authState.generation += 1;
  authState.accessToken = null;
  authState.user = null;
  authState.mode = null;
  sessionControl.inFlightGetSession = undefined;
  sessionControl.inFlightRefresh = undefined;
  const generation = authState.generation;
  return {
    isCurrent: () => {
      return authState.generation === generation;
    },
  };
}

function _readPublishedSessionResponse(
  authState: Readonly<AuthState>,
): (typeof AuthContracts.getSession)["__response"] | undefined {
  const { accessToken, user, mode } = authState;
  if (accessToken === null || user === null || mode === null) {
    return undefined;
  }
  return {
    session: {
      userId: user.id,
      email: user.email,
      accessToken: accessToken.token,
      accessTokenExpiresAt: accessToken.expiresAt,
      mode,
    },
  };
}

async function _waitForAuthTransitions(
  control: Readonly<AuthRefreshControl>,
): Promise<void> {
  // A transition can start in the same turn that the wait resolves.
  do {
    const pending = control.inFlightSignOut ?? control.inFlightSignIn;
    await pending?.catch(() => {
      return undefined;
    });
  } while (
    control.inFlightSignIn !== undefined ||
    control.inFlightSignOut !== undefined
  );
}

async function _trackTransition<T>(
  options: Readonly<{
    control: AuthRefreshControl;
    slot: "inFlightSignIn" | "inFlightSignOut";
    isCurrent: () => boolean;
    start: () => Promise<T>;
  }>,
): Promise<T> {
  const { control, slot, isCurrent, start } = options;
  const token = {};
  control.pendingTransition = token;
  const promise = start();
  if (isCurrent()) {
    control[slot] = promise;
  }
  _clearPending({ control, token });
  try {
    return await promise;
  } finally {
    if (control[slot] === promise) {
      control[slot] = undefined;
    }
  }
}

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
  const res = await AuthSessionCommitHelpers.commitAuthenticatedSession({
    context,
    hooks,
    data,
    isCurrent,
  });
  if (!res.committed) {
    throw new Error("Sign-in superseded");
  }
  return {
    userId: data.user.id,
    email: data.user.email,
    accessToken: res.accessToken,
    accessTokenExpiresAt: res.expiresAt,
  };
}

function _signInWithPassword(
  options: Readonly<
    AuthHandlerInvocation & {
      request: Readonly<{ email: string; password: string }>;
    }
  >,
): Promise<(typeof AuthContracts.signIn)["__response"]> {
  const { context, hooks, request } = options;
  const { isCurrent } = _beginAuthTransition(context);
  const priorSignOut = context.sessionControl.inFlightSignOut;
  return _trackTransition({
    control: context.sessionControl,
    slot: "inFlightSignIn",
    isCurrent,
    start: () => {
      return _runSignIn({ context, hooks, request, priorSignOut, isCurrent });
    },
  });
}

async function _runDesktopSessionLookup(
  options: Readonly<AuthHandlerInvocation>,
): Promise<(typeof AuthContracts.getSession)["__response"]> {
  const { context, hooks } = options;
  const generation = context.authState.generation;
  const isCurrent = () => {
    return context.authState.generation === generation;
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
    .with({ status: "ok" }, async ({ data }) => {
      const res = await AuthSessionCommitHelpers.commitAuthenticatedSession({
        context,
        hooks,
        data,
        isCurrent,
      });
      return res.committed && isCurrent()
        ? (_readPublishedSessionResponse(context.authState) ?? {
            session: null,
          })
        : { session: null };
    })
    .exhaustive();
}

async function _getDesktopSession(
  options: Readonly<AuthHandlerInvocation>,
): Promise<(typeof AuthContracts.getSession)["__response"]> {
  const { context, hooks } = options;
  const { authState, sessionControl: control } = context;
  const token =
    _readPublishedSessionResponse(authState) === undefined &&
    !AuthSessionCommitHelpers.isAuthTransitioning(control)
      ? {}
      : undefined;
  if (token !== undefined) {
    control.pendingTransition = token;
  }
  let lookup: AuthRefreshControl["inFlightGetSession"];
  try {
    await _waitForAuthTransitions(control);
    const published = _readPublishedSessionResponse(authState);
    if (published !== undefined) {
      return published;
    }
    if (control.inFlightGetSession !== undefined) {
      _clearPending({ control, token });
      return await control.inFlightGetSession;
    }
    lookup = _runDesktopSessionLookup({ context, hooks });
    control.inFlightGetSession = lookup;
    _clearPending({ control, token });
    return await lookup;
  } finally {
    _clearPending({ control, token });
    if (lookup !== undefined && control.inFlightGetSession === lookup) {
      control.inFlightGetSession = undefined;
    }
  }
}

async function _executeSignOut(
  options: Readonly<{
    priorSignOut: Promise<unknown> | undefined;
    hooks: Readonly<AuthLifecycleHooks>;
    deleteOutcome: Promise<unknown>;
  }>,
): Promise<(typeof AuthContracts.signOut)["__response"]> {
  const { priorSignOut, hooks, deleteOutcome } = options;
  let firstError: unknown;
  await priorSignOut?.catch(() => {
    return undefined;
  });
  try {
    await hooks.onSignedOut?.();
  } catch (error) {
    firstError = error;
  }
  const finalError = firstError ?? (await deleteOutcome);
  if (finalError !== undefined) {
    throw finalError;
  }
  return { ok: true as const };
}

function _signOut(
  options: Readonly<AuthHandlerInvocation>,
): Promise<(typeof AuthContracts.signOut)["__response"]> {
  const { context, hooks } = options;
  const { sessionControl: control } = context;
  const { isCurrent } = _beginAuthTransition(context);
  control.inFlightSignIn = undefined;
  const priorSignOut = control.inFlightSignOut;
  const deleteOutcome = AuthSessionHelpers.deleteSessionTokensFromKeychain({
    keychain: context.keychain,
    queueState: control,
  }).catch((error: unknown) => {
    return error;
  });
  return _trackTransition({
    control,
    slot: "inFlightSignOut",
    isCurrent,
    start: () => {
      return _executeSignOut({ priorSignOut, hooks, deleteOutcome });
    },
  });
}

function _buildJobAuth(options: Readonly<AuthHandlerInvocation>): JobAuth {
  const { context, hooks } = options;
  return {
    snapshot: () => {
      return AuthSessionCommitHelpers.snapshotDesktopSession(context);
    },
    refresh: async (expected) => {
      const result = await AuthSessionCommitHelpers.refreshSessionIfNeeded({
        context,
        hooks,
        force: true,
        expectedOwner: expected,
      });
      const snap = AuthSessionCommitHelpers.snapshotDesktopSession(context);
      return (
        result.refreshed &&
        snap.kind === "session" &&
        snap.mode === "online" &&
        snap.owner.userId === expected.userId &&
        snap.owner.generation === expected.generation
      );
    },
    suspend: (expected, rejectedToken) => {
      AuthSessionCommitHelpers.suspendDesktopSession({ context, expected, rejectedToken });
    },
  };
}

/**
 * Wires `auth.*` IPC handlers (`signIn`, `signOut`, `getSession`,
 * `refreshIfNeeded`) into `server`, returning a main-only {@link JobAuth} gate
 * for desktop job admission and recovery.
 */
export function registerAuthHandlers(
  options: Readonly<RegisterAuthHandlersOptions>,
): JobAuth {
  const { server, keychain, authState, hooks = {}, overrides = {} } = options;
  const context: AuthRefreshContext = {
    supabaseUrl:
      overrides.supabaseUrl ?? process.env.VITE_SUPABASE_API_URL ?? "",
    supabaseAnonKey:
      overrides.supabaseAnonKey ?? process.env.VITE_SUPABASE_ANON_KEY ?? "",
    keychain,
    authState,
    fetchFn: overrides.fetchFn ?? fetch,
    sessionControl: {
      inFlightSignIn: undefined,
      inFlightGetSession: undefined,
      inFlightRefresh: undefined,
      inFlightSignOut: undefined,
      pendingTransition: undefined,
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
  return _buildJobAuth({ context, hooks });
}
