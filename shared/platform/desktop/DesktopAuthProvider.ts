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

function _notify(
  options: Readonly<{
    session: Session | undefined;
    reason: AuthChangeReason;
  }>,
): void {
  listeners.forEach((cb) => {
    cb(options.session, options.reason);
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
  _notify({ session, reason: "signed-in" });
  return session;
}

async function _signOut(): Promise<void> {
  await callIpc(AuthContracts.signOut, {});
  _notify({ session: undefined, reason: "signed-out" });
}

async function _refreshIfNeeded(): Promise<void> {
  const reply = await callIpc(AuthContracts.refreshIfNeeded, {});
  if (!reply.refreshed) {
    return;
  }
  const session = await _getSession();
  if (session !== undefined) {
    _notify({ session, reason: "token-refreshed" });
  }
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
