/**
 * Web Supabase SDK reconciliation and serialization helpers used by
 * `authClientHelpers` when superseded sign-ins or failed winners must be
 * aligned back to the winning auth owner.
 */
import { AvaSupabase } from "$/db/supabase/AvaSupabase";
import { JobSession } from "$/ServerApiClient/jobs/JobSession/JobSession";
import type {
  AuthClientState,
  AuthSessionReadResult,
} from "./authClientHelpers.types";
import type { Session } from "@supabase/supabase-js";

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

/**
 * Reconciles the browser Supabase SDK back to the winning auth target recorded
 * on `state`, stopping or re-running whenever a newer transition or
 * independent sign-out advances `transitionSequence`.
 */
export function reconcileWebSdkToWinningTarget(
  state: AuthClientState,
): Promise<void> {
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

/**
 * Clears a dirty superseded web session from the Supabase SDK before a failed
 * winning sign-in re-probes auth state, fenced to `transitionSequence`.
 */
export function clearDirtyWebSession(options: {
  state: AuthClientState;
  transitionSequence: number;
}): Promise<boolean> {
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

/**
 * Awaits pending web SDK mutations, signs out through Supabase Auth while
 * suppressing the SDK's own `SIGNED_OUT` callback, and reconciles back if a
 * newer winning sign-in took ownership while sign-out was in flight.
 */
export async function signOutWebSdk(options: {
  state: AuthClientState;
  transitionSequence: number;
}): Promise<void> {
  const { state, transitionSequence } = options;
  await (state.webMutationQueue ?? Promise.resolve());
  if (state.transitionSequence !== transitionSequence) {
    return;
  }
  state.activeSignOutCount = (state.activeSignOutCount ?? 0) + 1;
  try {
    const { error } = await AvaSupabase.db().auth.signOut();
    if (error) {
      throw error;
    }
  } finally {
    state.activeSignOutCount = Math.max(0, (state.activeSignOutCount ?? 1) - 1);
  }
  if (
    state.transitionSequence !== transitionSequence &&
    state.winningWebTarget?.sequence === state.transitionSequence &&
    state.winningWebTarget.kind === "session"
  ) {
    await reconcileWebSdkToWinningTarget(state);
  }
}
