import { AuthSessionCommitHelpers } from "./AuthSessionCommitHelpers";
import { AuthSessionHelpers } from "./AuthSessionHelpers";
import type { AuthContracts } from "../../../../../shared/platform/ipc/contracts/AuthContracts";
import type {
  DesktopSession,
  Owner,
} from "../../../../../shared/platform/ipc/contracts/BackgroundJobContracts";
import type {
  AuthLifecycleHooks,
  MutableAuthState,
} from "./AuthSessionCommitHelpers";
import type {
  AuthTransportContext,
  KeychainQueueState,
} from "./AuthSessionHelpers";

const ORDINARY_REFRESH_THRESHOLD_MS = 60_000;

/** Active owner-fenced token refresh flight shared by concurrent callers. */
export type InFlightRefresh = {
  owner: Owner;
  promise: Promise<(typeof AuthContracts.refreshIfNeeded)["__response"]>;
};

/**
 * Session lifecycle control state shared between `registerAuthHandlers` and
 * `AuthSessionRefreshHelpers` to coordinate transitions and refresh flights.
 */
export type AuthRefreshControl = KeychainQueueState & {
  inFlightSignIn: Promise<unknown> | undefined;
  inFlightGetSession:
    | Promise<(typeof AuthContracts.getSession)["__response"]>
    | undefined;
  inFlightRefresh: InFlightRefresh | undefined;
  inFlightSignOut: Promise<unknown> | undefined;
  pendingTransition: object | undefined;
};

/**
 * Transport, mutable auth state, and lifecycle control needed to inspect,
 * suspend, transition, or refresh a desktop session.
 */
export type AuthRefreshContext = AuthTransportContext & {
  authState: MutableAuthState;
  sessionControl: AuthRefreshControl;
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

function _clearPendingTransition(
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
  authState.mode = undefined;
  sessionControl.inFlightGetSession = undefined;
  sessionControl.inFlightRefresh = undefined;
  const generation = authState.generation;
  return {
    isCurrent: () => {
      return authState.generation === generation;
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

async function _trackAuthTransition<T>(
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
  let promise: Promise<T>;
  try {
    promise = start();
    if (isCurrent()) {
      control[slot] = promise;
    }
  } finally {
    _clearPendingTransition({ control, token });
  }
  try {
    return await promise;
  } finally {
    if (control[slot] === promise) {
      control[slot] = undefined;
    }
  }
}

function _snapshotDesktopSession(
  context: Readonly<AuthRefreshContext>,
): DesktopSession {
  if (_isAuthTransitioning(context.sessionControl)) {
    return { kind: "transition" };
  }
  const { accessToken, user, mode, generation } = context.authState;
  if (accessToken === null || user === null || mode === undefined) {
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
    authState.mode === undefined ||
    authState.user.id !== expected.userId ||
    authState.generation !== expected.generation ||
    authState.accessToken.token !== rejectedToken
  ) {
    return;
  }
  authState.mode = "offline-cached";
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
    (authState.mode === undefined ||
      authState.user.id !== expectedOwner.userId ||
      authState.generation !== expectedOwner.generation)
  ) {
    return undefined;
  }
  const expiryCutoff = Date.now() + ORDINARY_REFRESH_THRESHOLD_MS;
  const shouldRefresh =
    force ||
    authState.mode === "offline-cached" ||
    authState.accessToken.expiresAt <= expiryCutoff;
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
  options: Readonly<
    RefreshOwnerOptions & { hooks: Readonly<AuthLifecycleHooks> }
  >,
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
      const commitResult =
        await AuthSessionCommitHelpers.commitAuthenticatedSession({
          context,
          hooks,
          data: exchanged.data,
          isCurrent,
        });
      if (commitResult.committed && isCurrent()) {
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
 * Transition fencing, non-secret session snapshot, late rejection suspension,
 * and owner-fenced refresh helpers used by `registerAuthHandlers`.
 */
export const AuthSessionRefreshHelpers = {
  /** Reports whether sign-in, sign-out, or unresolved restore is in flight. */
  isAuthTransitioning: _isAuthTransitioning,

  /** Clears `pendingTransition` only when it still matches `token`. */
  clearPendingTransition: _clearPendingTransition,

  /**
   * Synchronously advances `generation`, hides credentials, and clears lookup
   * and refresh flights for a new sign-in or sign-out attempt.
   */
  beginAuthTransition: _beginAuthTransition,

  /** Waits until all in-flight sign-in and sign-out transitions settle. */
  waitForAuthTransitions: _waitForAuthTransitions,

  /**
   * Tracks a sign-in or sign-out transition synchronously across `start`,
   * keeping `pendingTransition` balanced and clearing the slot only if owned.
   */
  trackAuthTransition: _trackAuthTransition,

  /** Builds a non-secret `DesktopSession` snapshot from auth state. */
  snapshotDesktopSession: _snapshotDesktopSession,

  /**
   * Downgrades a matching published owner/token to `offline-cached`, ignoring
   * late rejections for rotated tokens or superseded owners.
   */
  suspendDesktopSession: _suspendDesktopSession,

  /**
   * Refreshes an expiring, cached, or forced session with owner/generation
   * fencing, downgrading a still-current owner to `offline-cached` on failure.
   */
  refreshSessionIfNeeded: _refreshSessionIfNeeded,
};
