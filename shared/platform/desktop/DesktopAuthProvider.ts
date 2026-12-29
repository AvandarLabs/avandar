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

const AUTH_IPC_REPLY_TIMEOUT_MS = 15_000;

const listeners = new Set<(session: Session | undefined) => void>();
let authOpSequence = 0;

function _notify(session: Session | undefined): void {
  Array.from(listeners).forEach((cb) => {
    cb(session);
  });
}

async function _callDesktopAuthIpc<TRequest, TResponse>(
  options: Readonly<{
    contract: Readonly<IpcContract<TRequest, TResponse>>;
    request: Readonly<TRequest>;
  }>,
): Promise<TResponse> {
  const { contract, request } = options;
  const platform = await waitForPlatform();
  if (platform !== "desktop") {
    throw new Error("Desktop auth IPC requires the desktop platform");
  }
  const controller = new AbortController();
  const timer = setTimeout(() => {
    controller.abort();
  }, AUTH_IPC_REPLY_TIMEOUT_MS);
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
  });
  return reply.session ?? undefined;
}

async function _signIn(credentials: AuthCredentials): Promise<Session> {
  if (credentials.kind !== "password") {
    throw new Error(
      "DesktopAuthProvider only supports password sign-in for now",
    );
  }
  authOpSequence += 1;
  const opSequence = authOpSequence;
  const reply = await _callDesktopAuthIpc({
    contract: AuthContracts.signIn,
    request: {
      email: credentials.email,
      password: credentials.password,
    },
  });
  if (opSequence !== authOpSequence) {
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
}

async function _signOut(): Promise<void> {
  authOpSequence += 1;
  const opSequence = authOpSequence;
  await _callDesktopAuthIpc({
    contract: AuthContracts.signOut,
    request: {},
  });
  if (opSequence === authOpSequence) {
    _notify(undefined);
  }
}

async function _refreshIfNeeded(): Promise<void> {
  await _callDesktopAuthIpc({
    contract: AuthContracts.refreshIfNeeded,
    request: {},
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
 * timeouts so lost replies clean up their listeners.
 */
export const DesktopAuthProvider: AuthProvider = {
  getSession: _getSession,
  signIn: _signIn,
  signOut: _signOut,
  refreshIfNeeded: _refreshIfNeeded,
  onAuthChange: _onAuthChange,
};
