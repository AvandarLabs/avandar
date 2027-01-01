import { match } from "ts-pattern";
import { AuthContracts } from "../../../../../shared/platform/ipc/contracts/AuthContracts";
import { AuthSessionCommitHelpers } from "./AuthSessionCommitHelpers";
import { AuthSessionHelpers } from "./AuthSessionHelpers";
import { AuthSessionRefreshHelpers } from "./AuthSessionRefreshHelpers";
import type {
  DesktopSession,
  Owner,
} from "../../../../../shared/platform/ipc/contracts/BackgroundJobContracts";
import type { Keychain } from "../../services/createKeychain/createKeychain";
import type { IpcServer } from "../createIpcServer/createIpcServer";
import type {
  AuthLifecycleHooks,
  MutableAuthState,
} from "./AuthSessionCommitHelpers";
import type { AuthFetch } from "./AuthSessionHelpers";
import type {
  AuthRefreshContext,
  AuthRefreshControl,
} from "./AuthSessionRefreshHelpers";

/**
 * Mutable Bun-main auth state shared between `registerAuthHandlers` and
 * `registerServerApiHandlers`. Only the refresh token persists in the OS
 * keychain; access tokens stay in memory and mode/generation fence job egress.
 */
export type AuthState = MutableAuthState;

/**
 * Main-process job authentication gate returned by `registerAuthHandlers` for
 * desktop server-api handlers to inspect sessions, refresh, and suspend.
 */
export type JobAuth = {
  /** Returns the current non-secret desktop session snapshot. */
  snapshot: () => DesktopSession;
  /**
   * Forces an online refresh for `expected` when still the active owner and
   * generation, resolving true only after an online commit lands.
   */
  refresh: (expected: Readonly<Owner>) => Promise<boolean>;
  /**
   * Marks the active session `offline-cached` when `expected` and
   * `rejectedToken` match the published credentials, ignoring stale rejections.
   */
  suspend: (expected: Readonly<Owner>, rejectedToken: string) => void;
};

/** Creates a fresh {@link AuthState} for desktop boot. */
export function createAuthState(): AuthState {
  return { accessToken: null, user: null, mode: undefined, generation: 0 };
}

/** Dependencies, hooks, and overrides for desktop auth IPC handlers. */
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

function _readPublishedSessionResponse(
  authState: Readonly<AuthState>,
): (typeof AuthContracts.getSession)["__response"] | undefined {
  const { accessToken, user, mode } = authState;
  if (accessToken === null || user === null || mode === undefined) {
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
  const commitResult =
    await AuthSessionCommitHelpers.commitAuthenticatedSession({
      context,
      hooks,
      data,
      isCurrent,
    });
  if (!commitResult.committed) {
    throw new Error("Sign-in superseded");
  }
  return {
    userId: data.user.id,
    email: data.user.email,
    accessToken: commitResult.accessToken,
    accessTokenExpiresAt: commitResult.expiresAt,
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
  const { isCurrent } = AuthSessionRefreshHelpers.beginAuthTransition(context);
  const priorSignOut = context.sessionControl.inFlightSignOut;
  return AuthSessionRefreshHelpers.trackAuthTransition({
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
      const commitResult =
        await AuthSessionCommitHelpers.commitAuthenticatedSession({
          context,
          hooks,
          data,
          isCurrent,
        });
      return commitResult.committed && isCurrent()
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
    !AuthSessionRefreshHelpers.isAuthTransitioning(control)
      ? {}
      : undefined;
  if (token !== undefined) {
    control.pendingTransition = token;
  }
  let lookup: AuthRefreshControl["inFlightGetSession"];
  try {
    await AuthSessionRefreshHelpers.waitForAuthTransitions(control);
    const published = _readPublishedSessionResponse(authState);
    if (published !== undefined) {
      return published;
    }
    if (control.inFlightGetSession !== undefined) {
      AuthSessionRefreshHelpers.clearPendingTransition({ control, token });
      return await control.inFlightGetSession;
    }
    lookup = _runDesktopSessionLookup({ context, hooks });
    control.inFlightGetSession = lookup;
    AuthSessionRefreshHelpers.clearPendingTransition({ control, token });
    return await lookup;
  } finally {
    AuthSessionRefreshHelpers.clearPendingTransition({ control, token });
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
  const deleteError = await deleteOutcome;
  const finalError = firstError ?? deleteError;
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
  const { isCurrent } = AuthSessionRefreshHelpers.beginAuthTransition(context);
  control.inFlightSignIn = undefined;
  const priorSignOut = control.inFlightSignOut;
  const deleteOutcome = AuthSessionHelpers.deleteSessionTokensFromKeychain({
    keychain: context.keychain,
    queueState: control,
  }).catch((error: unknown) => {
    return error;
  });
  return AuthSessionRefreshHelpers.trackAuthTransition({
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
      return AuthSessionRefreshHelpers.snapshotDesktopSession(context);
    },
    refresh: async (expected) => {
      const result = await AuthSessionRefreshHelpers.refreshSessionIfNeeded({
        context,
        hooks,
        force: true,
        expectedOwner: expected,
      });
      const sessionSnapshot =
        AuthSessionRefreshHelpers.snapshotDesktopSession(context);
      return (
        result.refreshed &&
        sessionSnapshot.kind === "session" &&
        sessionSnapshot.mode === "online" &&
        sessionSnapshot.owner.userId === expected.userId &&
        sessionSnapshot.owner.generation === expected.generation
      );
    },
    suspend: (expected, rejectedToken) => {
      AuthSessionRefreshHelpers.suspendDesktopSession({
        context,
        expected,
        rejectedToken,
      });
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
    return AuthSessionRefreshHelpers.refreshSessionIfNeeded({ context, hooks });
  });
  return _buildJobAuth({ context, hooks });
}
