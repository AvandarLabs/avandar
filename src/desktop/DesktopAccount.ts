import { sleep } from "@avandar/utils";
import { DesktopDiagnostics } from "./DesktopDiagnostics";
import { DesktopErrorClassification } from "./DesktopErrorClassification";
import { DesktopHostRuntime } from "./DesktopHostRuntime";
import type { HostEvent } from "$/platform/ipc/contracts/HostContracts";
import type {
  SessionSnapshot,
  SessionState,
} from "$/platform/ipc/contracts/SessionContracts/SessionContracts";
import type {
  DesktopAccountSession,
  DesktopAccountState,
} from "./desktopSession.types";

const MAX_READ_RETRIES = 3;
const READ_BACKOFF_MS = 10;

function _makeInitialState(): DesktopAccountState {
  return {
    isOffline: false,
    hasReadError: false,
    isSigningOut: false,
    hasSignOutError: false,
  };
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

function _isOffline(options: {
  session: DesktopAccountSession;
  state: SessionState;
}): boolean {
  const { session, state } = options;
  if (state !== "refreshing") {
    return state === "offlineKnown";
  }
  // A part that starts again has not asked the server yet. It may have stopped
  // for another reason than the connection.
  return (
    session.account.isOffline &&
    session.reconciler?.snapshot.parts.session === "ready"
  );
}

/**
 * Whether the next session tells how an unanswered sign-out ended: nobody is
 * signed in any more, or the server has confirmed the person again.
 */
function _endsUnansweredSignOut(options: {
  session: DesktopAccountSession;
  nextSession: SessionSnapshot;
}): boolean {
  const { session, nextSession } = options;
  const { seq, state } = nextSession;
  const known = session.account.session;
  // The host can answer a sign-out before it reports the refusal, so a read
  // that only repeats the known state must not end it.
  return (
    known !== undefined &&
    seq > known.seq &&
    state !== known.state &&
    (_hidesPerson(state) || state === "online")
  );
}

/**
 * Takes over a session from an event or a read. A person who is no longer
 * signed in is dropped, so that no later state can show them again.
 */
function _applySession(options: {
  session: DesktopAccountSession;
  nextSession: SessionSnapshot;
  patch?: Partial<DesktopAccountState>;
}): void {
  const { session, nextSession, patch } = options;
  const { seq, state } = nextSession;
  _update({
    session,
    patch: {
      ...patch,
      session: _hidesPerson(state) ? { seq, state } : nextSession,
      isOffline: _isOffline({ session, state }),
      ...(_endsUnansweredSignOut({ session, nextSession })
        ? { hasSignOutError: false }
        : undefined),
    },
  });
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
      _applySession({
        session,
        nextSession: snapshot,
        patch: { hasReadError: false },
      });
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
      await sleep(delay);
      session.isAccountReadWanted = true;
    } else if (!session.disposed) {
      _update({ session, patch: { hasReadError: true } });
    }
  }
  session.isReadingAccount = false;
}

function _applyEvent(
  options: Readonly<{ session: DesktopAccountSession; event: HostEvent }>,
): void {
  const { session, event } = options;
  if (event.kind !== "session" || _isOutdated({ session, seq: event.seq })) {
    return;
  }
  const { state } = event.payload;
  const identity = session.account.session?.identity;
  _applySession({
    session,
    nextSession: identity
      ? { seq: event.seq, state, identity }
      : { seq: event.seq, state },
    // The server confirmed the session after the sign-out that had no answer.
    patch: state === "online" ? { hasSignOutError: false } : undefined,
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
  // The event with the new state may be lost.
  await _refresh(session);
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
  /**
   * Asks the host to sign out, and then reads the session again. A failure
   * stays visible in `account.hasSignOutError` until a later state ends it.
   */
  signOut: _signOut,
} as const;
