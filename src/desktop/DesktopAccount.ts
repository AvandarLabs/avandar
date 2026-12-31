import { DesktopDiagnostics } from "./DesktopDiagnostics";
import { DesktopErrorClassification } from "./DesktopErrorClassification";
import { DesktopHostRuntime } from "./DesktopHostRuntime";
import type { HostEvent } from "$/platform/ipc/contracts/HostContracts";
import type {
  SessionSnapshot,
  SessionState,
} from "$/platform/ipc/contracts/SessionContracts";
import type {
  DesktopAccountSession,
  DesktopAccountState,
} from "./desktopSession.types";

const MAX_READ_RETRIES = 3;
const READ_BACKOFF_MS = 10;

function _makeInitialState(): DesktopAccountState {
  return { hasReadError: false, isSigningOut: false, hasSignOutError: false };
}

function _hidesPerson(state: SessionState): boolean {
  return state === "signedOut" || state === "rejected";
}

function _update(options: {
  session: DesktopAccountSession;
  patch: Partial<DesktopAccountState>;
}): void {
  const { session, patch } = options;
  session.account = { ...session.account, ...patch };
  session.renderStart?.();
}

function _isOutdated(options: {
  session: DesktopAccountSession;
  seq: number;
}): boolean {
  const known = options.session.account.session;
  return known !== undefined && options.seq < known.seq;
}

function _recordFailure(error: unknown): void {
  DesktopDiagnostics.recordSession(
    DesktopErrorClassification.getSessionFailureFromError(error),
  );
}

async function _tryRead(session: DesktopAccountSession): Promise<boolean> {
  try {
    const snapshot = await DesktopHostRuntime.fetchValidatedSessionSnapshot();
    if (!session.disposed && !_isOutdated({ session, seq: snapshot.seq })) {
      _update({ session, patch: { session: snapshot, hasReadError: false } });
    }
    return true;
  } catch (error) {
    if (!session.disposed) {
      _recordFailure(error);
    }
    return false;
  }
}

async function _refresh(session: DesktopAccountSession): Promise<void> {
  session.isAccountReadWanted = true;
  // The running read may have begun too early, so its loop reads again.
  if (session.isReadingAccount) {
    return;
  }
  session.isReadingAccount = true;
  let failedReads = 0;
  while (session.isAccountReadWanted && !session.disposed) {
    session.isAccountReadWanted = false;
    if (await _tryRead(session)) {
      failedReads = 0;
    } else if (failedReads < MAX_READ_RETRIES) {
      failedReads += 1;
      const delay = READ_BACKOFF_MS * failedReads;
      await new Promise((resolve) => {
        setTimeout(resolve, delay);
      });
      session.isAccountReadWanted = true;
    } else if (!session.disposed) {
      _update({ session, patch: { hasReadError: true } });
    }
  }
  session.isReadingAccount = false;
}

function _applyEvent(options: {
  session: DesktopAccountSession;
  event: HostEvent;
}): void {
  const { session, event } = options;
  if (event.kind !== "session" || _isOutdated({ session, seq: event.seq })) {
    return;
  }
  const { state } = event.payload;
  const isPersonHidden = _hidesPerson(state);
  const identity = isPersonHidden
    ? undefined
    : session.account.session?.identity;
  const nextSession: SessionSnapshot = identity
    ? { seq: event.seq, state, identity }
    : { seq: event.seq, state };
  _update({
    session,
    patch: isPersonHidden
      ? { session: nextSession, hasSignOutError: false }
      : { session: nextSession },
  });
  void _refresh(session);
}

async function _signOut(session: DesktopAccountSession): Promise<void> {
  if (session.disposed || session.account.isSigningOut) {
    return;
  }
  _update({ session, patch: { isSigningOut: true, hasSignOutError: false } });
  try {
    await DesktopHostRuntime.invokeSessionSignOut();
    _update({ session, patch: { isSigningOut: false } });
  } catch (error) {
    if (!session.disposed) {
      _recordFailure(error);
      _update({
        session,
        patch: { isSigningOut: false, hasSignOutError: true },
      });
    }
  }
}

/**
 * Follows who is signed in to the desktop app. An event brings only the new
 * state, so the person comes from a separate read. Both carry the host's event
 * number, and the newer one always wins.
 *
 * Used by `startDesktop` for events and actions, and by `DesktopResnapshot`
 * after a gap in the events.
 */
export const DesktopAccount = {
  /** The account of a window that has not heard from the host yet. */
  makeInitialState: _makeInitialState,
  /**
   * Applies a `session` event at once, hiding a person who is no longer signed
   * in, and then reads the person again. Other events are ignored.
   */
  applyEvent: _applyEvent,
  /**
   * Reads the session after everything that has happened so far, with a few
   * retries. A failure stays visible in `account.hasReadError`.
   */
  refresh: _refresh,
  /** Asks the host to sign out. An event brings the new state. */
  signOut: _signOut,
} as const;
