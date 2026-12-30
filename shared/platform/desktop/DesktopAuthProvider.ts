import { callIpc } from "$/platform/ipc/client.ts";
import { AuthContracts } from "$/platform/ipc/contracts/AuthContracts.ts";
import type {
  AuthChangeReason,
  AuthCredentials,
  AuthProvider,
  Session,
  Unsubscribe,
} from "$/platform/types/AuthProvider.types.ts";

type DesktopAuthListener = (
  session: Session | undefined,
  reason?: AuthChangeReason,
) => void;

const listeners = new Set<DesktopAuthListener>();
let authTransitionSeq = 0;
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

async function _getSession(): Promise<Session | undefined> {
  const reply = await callIpc(AuthContracts.getSession, {});
  return reply.session ?? undefined;
}

async function _signIn(credentials: AuthCredentials): Promise<Session> {
  if (credentials.kind !== "password") {
    throw new Error(
      "DesktopAuthProvider only supports password sign-in for now",
    );
  }
  authTransitionSeq += 1;
  inFlightRefresh = undefined;
  const reply = await callIpc(AuthContracts.signIn, {
    email: credentials.email,
    password: credentials.password,
  });
  const session: Session = {
    userId: reply.userId,
    email: reply.email,
    accessToken: reply.accessToken,
    accessTokenExpiresAt: reply.accessTokenExpiresAt,
    mode: "online",
  };
  authTransitionSeq += 1;
  inFlightRefresh = undefined;
  _notify({ session, reason: "signed-in" });
  return session;
}

async function _signOut(): Promise<void> {
  authTransitionSeq += 1;
  inFlightRefresh = undefined;
  await callIpc(AuthContracts.signOut, {});
  authTransitionSeq += 1;
  inFlightRefresh = undefined;
  _notify({ session: undefined, reason: "signed-out" });
}

async function _runRefreshIfNeeded(seqBefore: number): Promise<void> {
  const reply = await callIpc(AuthContracts.refreshIfNeeded, {});
  if (!reply.refreshed || authTransitionSeq !== seqBefore) {
    return;
  }
  const session = await _getSession();
  if (
    authTransitionSeq !== seqBefore ||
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
  const seqBefore = authTransitionSeq;
  const refreshPromise = _runRefreshIfNeeded(seqBefore).finally(() => {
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
 * the short-lived access token crosses the IPC boundary. Auth-change
 * listeners observe sign-in, sign-out, and committed refresh calls from
 * this webview process.
 */
export const DesktopAuthProvider: AuthProvider = {
  getSession: _getSession,
  signIn: _signIn,
  signOut: _signOut,
  refreshIfNeeded: _refreshIfNeeded,
  onAuthChange: _onAuthChange,
};
