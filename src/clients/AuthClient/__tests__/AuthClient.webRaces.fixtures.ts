/**
 * Stateful GoTrue auth double and test fixtures for `AuthClient.webRaces.test`,
 * `AuthClient.webReadFencing.test`, and `AuthClient.webReconcileFencing.test`.
 */
import { vi } from "vitest";
import { JobSession } from "$/ServerApiClient/jobs/JobSession/JobSession";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import type { AuthChangeEvent, Session, User } from "@supabase/supabase-js";

type WebAuthCallback = (
  event: AuthChangeEvent,
  session: Session | null,
) => void;

/** Deferred promise handle for controlling async race ordering in tests. */
export type Deferred<T> = {
  promise: Promise<T>;
  resolve: (value: T) => void;
  reject: (reason?: unknown) => void;
};

type StatefulGoTrueState = {
  callbacks: Set<WebAuthCallback>;
  sessionsByToken: Map<string, Session>;
  currentSession: Session | null;
  getSessionGate: Deferred<void> | undefined;
  setSessionGate: Deferred<void> | undefined;
  setSessionError: Error | undefined;
};

function _createDeferred<T>(): Deferred<T> {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

/** Creates a synthetic Supabase web user and session pair for tests. */
export function makeWebSession(userId: string): {
  user: User;
  session: Session;
} {
  const user = createPartialDoubleForTest<User>({
    id: userId,
    email: `${userId}@example.com`,
  });
  const session = createPartialDoubleForTest<Session>({
    access_token: `tok-${userId}`,
    refresh_token: `ref-${userId}`,
    expires_at: Math.floor((Date.now() + 600_000) / 1000),
    user,
  });
  return { user, session };
}

function _emit(options: {
  state: StatefulGoTrueState;
  event: AuthChangeEvent;
  session: Session | null;
}): void {
  const { state, event, session } = options;
  Array.from(state.callbacks).forEach((cb) => {
    cb(event, session);
  });
}

function _createGetSessionSpy(
  state: StatefulGoTrueState,
): ReturnType<typeof vi.fn> {
  return vi.fn(async () => {
    const snap = state.currentSession;
    if (state.getSessionGate !== undefined) {
      const gate = state.getSessionGate;
      state.getSessionGate = undefined;
      await gate.promise;
      return { data: { session: snap }, error: null };
    }
    return { data: { session: state.currentSession }, error: null };
  });
}

function _createSetSessionSpy(
  state: StatefulGoTrueState,
): ReturnType<typeof vi.fn> {
  return vi.fn(
    async (tokens: { access_token: string; refresh_token: string }) => {
      if (state.setSessionGate !== undefined) {
        const gate = state.setSessionGate;
        state.setSessionGate = undefined;
        await gate.promise;
      }
      if (state.setSessionError !== undefined) {
        const err = state.setSessionError;
        state.setSessionError = undefined;
        return { data: { user: null, session: null }, error: err };
      }
      const restored = state.sessionsByToken.get(tokens.access_token) ?? null;
      state.currentSession = restored;
      if (restored !== null) {
        _emit({ state, event: "SIGNED_IN", session: restored });
      }
      return {
        data: { user: restored?.user ?? null, session: restored },
        error: null,
      };
    },
  );
}

type StatefulGoTrueAuthDouble = {
  getSession: ReturnType<typeof vi.fn>;
  signInWithPassword: ReturnType<typeof vi.fn>;
  signOut: ReturnType<typeof vi.fn>;
  setSession: ReturnType<typeof vi.fn>;
  onAuthStateChange: ReturnType<typeof vi.fn>;
};

function _buildAuthDouble(
  state: StatefulGoTrueState,
): StatefulGoTrueAuthDouble {
  return {
    getSession: _createGetSessionSpy(state),
    signInWithPassword: vi.fn(),
    signOut: vi.fn(async () => {
      state.currentSession = null;
      _emit({ state, event: "SIGNED_OUT", session: null });
      return { error: null };
    }),
    setSession: _createSetSessionSpy(state),
    onAuthStateChange: vi.fn((cb: WebAuthCallback) => {
      state.callbacks.add(cb);
      return {
        data: {
          subscription: {
            id: "web-sub",
            callback: cb,
            unsubscribe: () => {
              state.callbacks.delete(cb);
            },
          },
        },
      };
    }),
  };
}

function _queueDeferredSignIn(options: {
  state: StatefulGoTrueState;
  auth: StatefulGoTrueAuthDouble;
}): {
  finishWith: (data: { user: User; session: Session }) => void;
  failWith: (err: Error) => void;
} {
  const { state, auth } = options;
  const gate = _createDeferred<{
    data: { user: User; session: Session } | { user: null; session: null };
    error: Error | null;
  }>();
  auth.signInWithPassword.mockReturnValueOnce(gate.promise);
  return {
    finishWith: (data) => {
      state.sessionsByToken.set(data.session.access_token, data.session);
      state.currentSession = data.session;
      _emit({ state, event: "SIGNED_IN", session: data.session });
      gate.resolve({ data, error: null });
    },
    failWith: (err) => {
      gate.resolve({ data: { user: null, session: null }, error: err });
    },
  };
}

function _queueDeferredSignOut(options: {
  state: StatefulGoTrueState;
  auth: StatefulGoTrueAuthDouble;
}): {
  succeedWithoutClearing: () => void;
  failWith: (err: Error) => void;
  clearAndFailWith: (err: Error) => void;
} {
  const { state, auth } = options;
  const gate = _createDeferred<{ error: Error | null }>();
  auth.signOut.mockImplementationOnce(() => {
    return gate.promise;
  });
  return {
    succeedWithoutClearing: () => {
      gate.resolve({ error: null });
    },
    failWith: (err) => {
      gate.resolve({ error: err });
    },
    clearAndFailWith: (err) => {
      state.currentSession = null;
      _emit({ state, event: "SIGNED_OUT", session: null });
      gate.resolve({ error: err });
    },
  };
}

function _resetGoTrueState(options: {
  state: StatefulGoTrueState;
  auth: StatefulGoTrueAuthDouble;
}): void {
  const { state, auth } = options;
  auth.signInWithPassword.mockReset();
  state.callbacks.clear();
  state.sessionsByToken.clear();
  state.currentSession = null;
  state.getSessionGate = undefined;
  state.setSessionGate = undefined;
  state.setSessionError = undefined;
}

/** Stateful GoTrue auth double interface used by web race tests. */
export type StatefulGoTrueMock = {
  auth: StatefulGoTrueAuthDouble;
  getCurrent: () => Session | null;
  queueDeferredSignIn: () => {
    finishWith: (data: { user: User; session: Session }) => void;
    failWith: (err: Error) => void;
  };
  queueDeferredSignOut: () => {
    succeedWithoutClearing: () => void;
    failWith: (err: Error) => void;
    clearAndFailWith: (err: Error) => void;
  };
  emitExternalSignedOut: () => void;
  pauseNextGetSession: () => Deferred<void>;
  pauseNextSetSession: () => Deferred<void>;
  failNextSetSession: (err: Error) => void;
  reset: () => void;
};

/** Creates a stateful GoTrue mock persisting sessions and emitting events. */
export function createStatefulGoTrueMock(): StatefulGoTrueMock {
  const state: StatefulGoTrueState = {
    callbacks: new Set(),
    sessionsByToken: new Map(),
    currentSession: null,
    getSessionGate: undefined,
    setSessionGate: undefined,
    setSessionError: undefined,
  };
  const auth = _buildAuthDouble(state);
  return {
    auth,
    getCurrent: () => {
      return state.currentSession;
    },
    queueDeferredSignIn: () => {
      return _queueDeferredSignIn({ state, auth });
    },
    queueDeferredSignOut: () => {
      return _queueDeferredSignOut({ state, auth });
    },
    emitExternalSignedOut: () => {
      state.currentSession = null;
      _emit({ state, event: "SIGNED_OUT", session: null });
    },
    pauseNextGetSession: () => {
      state.getSessionGate = _createDeferred<void>();
      return state.getSessionGate;
    },
    pauseNextSetSession: () => {
      state.setSessionGate = _createDeferred<void>();
      return state.setSessionGate;
    },
    failNextSetSession: (err) => {
      state.setSessionError = err;
    },
    reset: () => {
      _resetGoTrueState({ state, auth });
    },
  };
}

/** Configures `JobSession` for web platform reading from the GoTrue mock. */
export function configureWebJobSessionForGoTrue(
  goTrue: StatefulGoTrueMock,
): void {
  JobSession.__configureForTests({
    isDesktopHost: () => {
      return false;
    },
    waitForPlatform: async () => {
      return "web";
    },
    readWebSession: async () => {
      const current = goTrue.getCurrent();
      if (current === null) {
        return { kind: "signedOut" };
      }
      return {
        kind: "session",
        userId: current.user.id,
        expiresAt: Date.now() + 600_000,
      };
    },
  });
}
