import { callIpc } from "$/platform/ipc/client.ts";
import { AuthContracts } from "$/platform/ipc/contracts/AuthContracts.ts";
import { waitForPlatform } from "$/platform/waitForPlatform/waitForPlatform.ts";
import type { IpcContract } from "$/platform/ipc/contracts/defineIpcContract.ts";
import type {
  AuthChangeReason,
  AuthCredentials,
  AuthProvider,
  Session,
  Unsubscribe,
} from "$/platform/types/AuthProvider.types.ts";

const AUTH_SIGN_OUT_IPC_TIMEOUT_MS = 15_000;
const AUTH_SESSION_IPC_TIMEOUT_MS = 120_000;

type DesktopAuthListener = (
  session: Session | undefined,
  reason?: AuthChangeReason,
) => void;

const listeners = new Set<DesktopAuthListener>();
let authOpSequence = 0;
let activeTransitionController: AbortController | undefined;
let inFlightRefresh: Promise<void> | undefined;

function _notify(
  options: Readonly<{
    session: Session | undefined;
    reason: AuthChangeReason;
  }>,
): void {
  Array.from(listeners).forEach((listener) => {
    if (listeners.has(listener)) {
      listener(options.session, options.reason);
    }
  });
}

/**
 * Advances the auth sequence so that work started earlier, including an
 * in-flight refresh, can no longer publish its result.
 */
function _supersedeEarlierAuthWork(): number {
  authOpSequence += 1;
  inFlightRefresh = undefined;
  return authOpSequence;
}

function _beginDesktopAuthOp(): {
  opSequence: number;
  signal: AbortSignal;
  cleanup: () => void;
} {
  const opSequence = _supersedeEarlierAuthWork();
  activeTransitionController?.abort();
  const controller = new AbortController();
  activeTransitionController = controller;
  return {
    opSequence,
    signal: controller.signal,
    cleanup: () => {
      if (activeTransitionController === controller) {
        activeTransitionController = undefined;
      }
    },
  };
}

type DesktopAuthIpcOptions<TRequest, TResponse> = {
  contract: Readonly<IpcContract<TRequest, TResponse>>;
  request: Readonly<TRequest>;
  timeoutMs: number;
  signal?: AbortSignal;
  opSequence?: number;
};

async function _callDesktopAuthIpc<TRequest, TResponse>(
  options: Readonly<DesktopAuthIpcOptions<TRequest, TResponse>>,
): Promise<TResponse> {
  const { contract, request, timeoutMs, signal, opSequence } = options;
  const platform = await waitForPlatform(signal);
  if (opSequence !== undefined && opSequence !== authOpSequence) {
    throw new Error("Desktop auth operation superseded");
  }
  if (platform !== "desktop") {
    throw new Error("Desktop auth IPC requires the desktop platform");
  }
  const controller = new AbortController();
  const timer = setTimeout(() => {
    controller.abort();
  }, timeoutMs);
  try {
    return await callIpc(contract, request, controller.signal);
  } finally {
    clearTimeout(timer);
  }
}

async function _getSession(): Promise<Session | undefined> {
  const reply = await _callDesktopAuthIpc({
    contract: AuthContracts.getSession,
    request: {},
    timeoutMs: AUTH_SESSION_IPC_TIMEOUT_MS,
  });
  return reply.session ?? undefined;
}

async function _signIn(credentials: AuthCredentials): Promise<Session> {
  if (credentials.kind !== "password") {
    throw new Error(
      "DesktopAuthProvider only supports password sign-in for now",
    );
  }
  const op = _beginDesktopAuthOp();
  try {
    const reply = await _callDesktopAuthIpc({
      contract: AuthContracts.signIn,
      request: {
        email: credentials.email,
        password: credentials.password,
      },
      timeoutMs: AUTH_SESSION_IPC_TIMEOUT_MS,
      signal: op.signal,
      opSequence: op.opSequence,
    });
    if (op.opSequence !== authOpSequence) {
      throw new Error("Sign-in superseded");
    }
    const session: Session = {
      userId: reply.userId,
      email: reply.email,
      accessToken: reply.accessToken,
      accessTokenExpiresAt: reply.accessTokenExpiresAt,
      mode: "online",
    };
    // A refresh that started while this sign-in was pending is now stale.
    _supersedeEarlierAuthWork();
    _notify({ session, reason: "signed-in" });
    return session;
  } finally {
    op.cleanup();
  }
}

async function _signOut(): Promise<void> {
  const op = _beginDesktopAuthOp();
  try {
    await _callDesktopAuthIpc({
      contract: AuthContracts.signOut,
      request: {},
      timeoutMs: AUTH_SIGN_OUT_IPC_TIMEOUT_MS,
      signal: op.signal,
      opSequence: op.opSequence,
    });
    if (op.opSequence === authOpSequence) {
      // A refresh that started while this sign-out was pending is now stale.
      _supersedeEarlierAuthWork();
      _notify({ session: undefined, reason: "signed-out" });
    }
  } finally {
    op.cleanup();
  }
}

async function _runRefreshIfNeeded(sequenceBefore: number): Promise<void> {
  const reply = await _callDesktopAuthIpc({
    contract: AuthContracts.refreshIfNeeded,
    request: {},
    timeoutMs: AUTH_SESSION_IPC_TIMEOUT_MS,
  });
  if (!reply.refreshed || authOpSequence !== sequenceBefore) {
    return;
  }
  const session = await _getSession();
  if (
    authOpSequence !== sequenceBefore ||
    session === undefined ||
    session.mode !== "online"
  ) {
    return;
  }
  _notify({ session, reason: "token-refreshed" });
}

function _refreshIfNeeded(): Promise<void> {
  if (inFlightRefresh !== undefined) {
    return inFlightRefresh;
  }
  const refreshPromise = _runRefreshIfNeeded(authOpSequence).finally(() => {
    if (inFlightRefresh === refreshPromise) {
      inFlightRefresh = undefined;
    }
  });
  inFlightRefresh = refreshPromise;
  return refreshPromise;
}

function _onAuthChange(callback: DesktopAuthListener): Unsubscribe {
  listeners.add(callback);
  return () => {
    listeners.delete(callback);
  };
}

/**
 * Desktop {@link AuthProvider} implementation that routes through IPC to
 * the Bun-main process. The refresh token lives in the OS keychain; only
 * the short-lived access token crosses the IPC boundary. Subscriptions attach
 * immediately while IPC methods await platform readiness with bounded reply
 * timeouts and transition fencing so superseded ops never send IPC.
 * Auth-change listeners observe sign-in, sign-out, and committed refresh
 * calls from this webview process.
 */
export const DesktopAuthProvider: AuthProvider = {
  getSession: _getSession,
  signIn: _signIn,
  signOut: _signOut,
  refreshIfNeeded: _refreshIfNeeded,
  onAuthChange: _onAuthChange,
};
