import { AvaSupabase } from "$/db/supabase/AvaSupabase";
import { JobSession } from "$/ServerApiClient/jobs/JobSession/JobSession";
import type {
  AuthClientState,
  AuthSessionReadResult,
} from "./authClientHelpers.types";
import type { Session, User, WeakPassword } from "@supabase/supabase-js";

async function _localSignOutWeb(state: AuthClientState): Promise<boolean> {
  state.activeSignOutCount = (state.activeSignOutCount ?? 0) + 1;
  try {
    const { error } = await AvaSupabase.db().auth.signOut({ scope: "local" });
    return error === null || error === undefined;
  } catch {
    return false;
  } finally {
    state.activeSignOutCount = Math.max(0, (state.activeSignOutCount ?? 1) - 1);
  }
}

async function _readLiveWebSession(): Promise<AuthSessionReadResult> {
  try {
    const { data, error } = await AvaSupabase.db().auth.getSession();
    if (error) {
      return { kind: "unavailable" };
    }
    return { kind: "known", session: data.session ?? undefined };
  } catch {
    return { kind: "unavailable" };
  }
}

function _isSameWebSession(options: {
  liveSession: Session | undefined;
  targetSession: Session;
}): boolean {
  const { liveSession, targetSession } = options;
  return (
    liveSession !== undefined &&
    liveSession.user.id === targetSession.user.id &&
    liveSession.access_token === targetSession.access_token
  );
}

async function _tryRestoreWebSession(targetSession: Session): Promise<boolean> {
  const auth = AvaSupabase.db().auth;
  if (typeof auth.setSession !== "function") {
    return false;
  }
  try {
    const result = await auth.setSession({
      access_token: targetSession.access_token,
      refresh_token: targetSession.refresh_token ?? "",
    });
    return result?.error === null || result?.error === undefined;
  } catch {
    return false;
  }
}

async function _syncAfterRestoreFallback(options: {
  state: AuthClientState;
  expectedSequence: number;
}): Promise<"done" | "retry"> {
  const { state, expectedSequence } = options;
  await _localSignOutWeb(state);
  if ((state.transitionSequence ?? 0) !== expectedSequence) {
    state.supersededWebSignInDirty = true;
    return "retry";
  }
  const live = await _readLiveWebSession();
  if ((state.transitionSequence ?? 0) !== expectedSequence) {
    return "retry";
  }
  if (live.kind === "unavailable") {
    JobSession.beginTransition();
    JobSession.markRootBootstrapPending({ fromFailedTransition: true });
    return "done";
  }
  state.supersededWebSignInDirty = false;
  if (live.session === undefined) {
    state.winningWebTarget = {
      sequence: expectedSequence,
      kind: "signedOut",
    };
    JobSession.observe("SIGNED_OUT", undefined);
    state.onWebSessionSync?.("SIGNED_OUT", null);
    return "done";
  }
  state.winningWebTarget = {
    sequence: expectedSequence,
    kind: "session",
    session: live.session,
  };
  JobSession.observe("SIGNED_IN", live.session.user.id);
  state.onWebSessionSync?.("SIGNED_IN", live.session);
  return "done";
}

async function _reconcileWebSessionTarget(options: {
  state: AuthClientState;
  expectedSequence: number;
  targetSession: Session;
}): Promise<"done" | "retry"> {
  const { state, expectedSequence, targetSession } = options;
  const live = await _readLiveWebSession();
  if ((state.transitionSequence ?? 0) !== expectedSequence) {
    return "retry";
  }
  if (
    live.kind === "known" &&
    _isSameWebSession({ liveSession: live.session, targetSession })
  ) {
    state.supersededWebSignInDirty = false;
    return "done";
  }
  const restored = await _tryRestoreWebSession(targetSession);
  if ((state.transitionSequence ?? 0) !== expectedSequence) {
    state.supersededWebSignInDirty = true;
    return "retry";
  }
  if (restored) {
    state.supersededWebSignInDirty = false;
    return "done";
  }
  return _syncAfterRestoreFallback({ state, expectedSequence });
}

async function _reconcileWebStep(
  state: AuthClientState,
): Promise<"done" | "retry"> {
  const expectedSequence = state.transitionSequence ?? 0;
  const target = state.winningWebTarget;
  if (target === undefined || target.sequence !== expectedSequence) {
    return "done";
  }
  if (target.kind === "signedOut") {
    const cleared = await _localSignOutWeb(state);
    if ((state.transitionSequence ?? 0) !== expectedSequence) {
      state.supersededWebSignInDirty = true;
      return "retry";
    }
    if (cleared) {
      state.supersededWebSignInDirty = false;
    }
    return "done";
  }
  return _reconcileWebSessionTarget({
    state,
    expectedSequence,
    targetSession: target.session,
  });
}

async function _runReconcileLoop(state: AuthClientState): Promise<void> {
  const outcome = await _reconcileWebStep(state);
  if (outcome === "retry") {
    await _runReconcileLoop(state);
  }
}

function _enqueueWebMutation(options: {
  state: AuthClientState;
  task: () => Promise<void>;
}): Promise<void> {
  const { state, task } = options;
  const prior = state.webMutationQueue ?? Promise.resolve();
  const current = prior.then(task, task);
  state.webMutationQueue = current.then(
    () => {},
    () => {},
  );
  return current;
}

function _enqueueReconcile(state: AuthClientState): Promise<void> {
  return _enqueueWebMutation({
    state,
    task: async () => {
      state.reconcilingCount = (state.reconcilingCount ?? 0) + 1;
      try {
        await _runReconcileLoop(state);
      } finally {
        state.reconcilingCount = Math.max(0, (state.reconcilingCount ?? 1) - 1);
      }
    },
  });
}

async function _reconcileAfterWebSignOut(options: {
  state: AuthClientState;
  transitionSequence: number;
  failed: boolean;
}): Promise<void> {
  const { state, transitionSequence, failed } = options;
  if (state.transitionSequence !== transitionSequence) {
    state.supersededWebSignInDirty = true;
    if (state.winningWebTarget?.sequence === state.transitionSequence) {
      await _enqueueReconcile(state);
    }
    return;
  }
  if (failed) {
    return;
  }
  const needsReconcile = state.supersededWebSignInDirty === true;
  state.winningWebTarget = {
    sequence: transitionSequence,
    kind: "signedOut",
  };
  if (needsReconcile) {
    await _enqueueReconcile(state);
  } else {
    state.supersededWebSignInDirty = false;
  }
}

/** Options for executing and fencing a web password sign-in through GoTrue. */
export type SignInWebSdkOptions = {
  email: string;
  password: string;
  captchaToken?: string;
  state: AuthClientState;
  transitionSequence: number;
};

async function _signInWebSdk(
  options: Readonly<SignInWebSdkOptions>,
): Promise<{ user: User; session: Session; weakPassword?: WeakPassword }> {
  const { email, password, captchaToken, state, transitionSequence } = options;
  const { data, error } = await AvaSupabase.db().auth.signInWithPassword({
    email,
    password,
    options: { captchaToken },
  });
  if (error) {
    throw error;
  }
  if (state.transitionSequence !== transitionSequence) {
    const target = state.winningWebTarget;
    if (
      target?.kind !== "session" ||
      target.sequence !== state.webReauthenticationSequence ||
      target.session.user.id !== data.session.user.id
    ) {
      state.supersededWebSignInDirty = true;
    }
    if (target?.sequence === state.transitionSequence) {
      await _enqueueReconcile(state);
    }
    throw new Error("Sign-in superseded");
  }
  state.isManuallySignedOut = false;
  state.supersededWebSignInDirty = false;
  state.winningWebTarget = {
    sequence: transitionSequence,
    kind: "session",
    session: data.session,
  };
  JobSession.observe("SIGNED_IN", data.user.id);
  state.onWebSessionSync?.("SIGNED_IN", data.session);
  return data;
}

function _clearDirtyWebSession(
  options: Readonly<{
    state: AuthClientState;
    transitionSequence: number;
  }>,
): Promise<boolean> {
  const { state, transitionSequence } = options;
  let cleared = false;
  return _enqueueWebMutation({
    state,
    task: async () => {
      if (
        !state.supersededWebSignInDirty ||
        state.transitionSequence !== transitionSequence
      ) {
        return;
      }
      state.reconcilingCount = (state.reconcilingCount ?? 0) + 1;
      try {
        const didClear = await _localSignOutWeb(state);
        if (state.transitionSequence !== transitionSequence) {
          state.supersededWebSignInDirty = true;
          await _runReconcileLoop(state);
          return;
        }
        if (didClear) {
          state.supersededWebSignInDirty = false;
          cleared = true;
        }
      } finally {
        state.reconcilingCount = Math.max(0, (state.reconcilingCount ?? 1) - 1);
      }
    },
  }).then(() => {
    return cleared;
  });
}

async function _signOutWebSdk(
  options: Readonly<{
    state: AuthClientState;
    transitionSequence: number;
  }>,
): Promise<void> {
  const { state, transitionSequence } = options;
  await (state.webMutationQueue ?? Promise.resolve());
  if (state.transitionSequence !== transitionSequence) {
    return;
  }
  state.activeSignOutCount = (state.activeSignOutCount ?? 0) + 1;
  const failure = await (async (): Promise<{ error: unknown } | undefined> => {
    try {
      const { error } = await AvaSupabase.db().auth.signOut();
      return error ? { error } : undefined;
    } catch (error) {
      return { error };
    } finally {
      state.activeSignOutCount = Math.max(
        0,
        (state.activeSignOutCount ?? 1) - 1,
      );
    }
  })();
  await _reconcileAfterWebSignOut({
    state,
    transitionSequence,
    failed: failure !== undefined,
  });
  if (failure !== undefined) {
    throw failure.error;
  }
}

/**
 * Web Supabase SDK reconciliation and serialization helpers used by
 * `authClientHelpers` and `readFencedWebSessionForAuth` when superseded
 * sign-ins or failed winners must be aligned back to the winning auth owner.
 */
export const AuthWebReconcileHelpers = {
  /** Reads the live browser Supabase session without modifying client state. */
  readLiveWebSession: _readLiveWebSession,
  /** Queues a web GoTrue reconciliation pass toward the winning target. */
  reconcileWebSession: _enqueueReconcile,
  /**
   * Signs in via browser Supabase Auth, reconciling superseded resolutions
   * back to the recorded winning auth target.
   */
  signInWebSdk: _signInWebSdk,
  /**
   * Clears a dirty superseded web session from the Supabase SDK before a
   * failed-transition re-probe or a fenced session read, fenced to
   * `transitionSequence`.
   */
  clearDirtyWebSession: _clearDirtyWebSession,
  /**
   * Awaits pending web SDK mutations, signs out through Supabase Auth while
   * suppressing the SDK's own `SIGNED_OUT` callback, and reconciles GoTrue on
   * both superseded completions and dirty overlapping sign-ins.
   */
  signOutWebSdk: _signOutWebSdk,
};
