import { callIpc } from "$/platform/ipc/client.ts";
import { AuthContracts } from "$/platform/ipc/contracts/AuthContracts.ts";
import { waitForPlatform } from "$/platform/waitForPlatform/waitForPlatform.ts";
import type { IpcContract } from "$/platform/ipc/contracts/defineIpcContract.ts";
import type {
  AuthCredentials,
  AuthProvider,
  Session,
  Unsubscribe,
} from "$/platform/types/AuthProvider.types.ts";

const AUTH_SIGN_OUT_IPC_TIMEOUT_MS = 15_000;
const AUTH_SESSION_IPC_TIMEOUT_MS = 120_000;

const listeners = new Set<(session: Session | undefined) => void>();
let authOpSequence = 0;
let activeTransitionController: AbortController | undefined;

function _notify(session: Session | undefined): void {
  Array.from(listeners).forEach((cb) => {
    cb(session);
  });
}

function _beginDesktopAuthOp(): {
  opSequence: number;
  signal: AbortSignal;
  cleanup: () => void;
} {
  authOpSequence += 1;
  const opSequence = authOpSequence;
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

type DesktopAuthIpcOptions<TRequest, TResponse> = Readonly<{
  contract: Readonly<IpcContract<TRequest, TResponse>>;
  request: Readonly<TRequest>;
  timeoutMs: number;
  signal?: AbortSignal;
  opSequence?: number;
}>;

async function _callDesktopAuthIpc<TRequest, TResponse>(
  options: DesktopAuthIpcOptions<TRequest, TResponse>,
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
    _notify(session);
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
      _notify(undefined);
    }
  } finally {
    op.cleanup();
  }
}

async function _refreshIfNeeded(): Promise<void> {
  await _callDesktopAuthIpc({
    contract: AuthContracts.refreshIfNeeded,
    request: {},
    timeoutMs: AUTH_SESSION_IPC_TIMEOUT_MS,
  });
}

function _onAuthChange(
  callback: (session: Session | undefined) => void,
): Unsubscribe {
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
 */
export const DesktopAuthProvider: AuthProvider = {
  getSession: _getSession,
  signIn: _signIn,
  signOut: _signOut,
  refreshIfNeeded: _refreshIfNeeded,
  onAuthChange: _onAuthChange,
};
