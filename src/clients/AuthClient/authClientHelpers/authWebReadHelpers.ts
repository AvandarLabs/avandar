/**
 * Fenced web session reads serialized behind pending GoTrue reconciliation
 * writes and dirty superseded sign-in cleanup.
 */
import { JobSession } from "$/ServerApiClient/jobs/JobSession/JobSession";
import {
  clearDirtyWebSession,
  readLiveWebSession,
  reconcileWebSession,
} from "./authWebReconcileHelpers";
import type {
  AuthClientState,
  AuthSessionReadResult,
} from "./authClientHelpers.types";

async function _awaitWebMutationQueue(state: AuthClientState): Promise<void> {
  let pending = state.webMutationQueue;
  while (pending !== undefined) {
    await pending;
    if (state.webMutationQueue === pending) {
      return;
    }
    pending = state.webMutationQueue;
  }
}

async function _cleanDirtyWebSessionBeforeRead(
  state: AuthClientState,
): Promise<boolean> {
  if (JobSession.isTransitioning() || (state.activeTransitionCount ?? 0) > 0) {
    return false;
  }
  const expectedSequence = state.transitionSequence ?? 0;
  if (state.winningWebTarget?.sequence === expectedSequence) {
    await reconcileWebSession(state);
  } else {
    await clearDirtyWebSession({ state, transitionSequence: expectedSequence });
  }
  return (
    !state.supersededWebSignInDirty &&
    (state.transitionSequence ?? 0) === expectedSequence
  );
}

function _recordConfirmedTarget(options: {
  state: AuthClientState;
  sequenceBeforeRead: number;
  result: AuthSessionReadResult;
}): void {
  const { state, sequenceBeforeRead, result } = options;
  if (
    result.kind !== "known" ||
    sequenceBeforeRead === 0 ||
    JobSession.isTransitioning() ||
    state.winningWebTarget?.sequence === sequenceBeforeRead
  ) {
    return;
  }
  state.winningWebTarget =
    result.session === undefined
      ? { sequence: sequenceBeforeRead, kind: "signedOut" }
      : {
          sequence: sequenceBeforeRead,
          kind: "session",
          session: result.session,
        };
}

function _contradictsWinningTarget(options: {
  state: AuthClientState;
  sequenceBeforeRead: number;
  result: AuthSessionReadResult;
}): boolean {
  const { state, sequenceBeforeRead, result } = options;
  if ((state.activeTransitionCount ?? 0) === 0 || result.kind !== "known") {
    return false;
  }
  const target = state.winningWebTarget;
  if (target === undefined || target.sequence !== sequenceBeforeRead) {
    return true;
  }
  if (target.kind === "signedOut") {
    return result.session !== undefined;
  }
  return (
    result.session === undefined ||
    result.session.user.id !== target.session.user.id ||
    result.session.access_token !== target.session.access_token
  );
}

function _isReadStaleOrContaminated(options: {
  state: AuthClientState;
  sequenceBeforeRead: number;
  queueBeforeRead: Promise<void> | undefined;
  result: AuthSessionReadResult;
}): boolean {
  const { state, sequenceBeforeRead, queueBeforeRead, result } = options;
  return (
    JobSession.isTransitioning() ||
    state.supersededWebSignInDirty === true ||
    (state.transitionSequence ?? 0) !== sequenceBeforeRead ||
    state.webMutationQueue !== queueBeforeRead ||
    (state.reconcilingCount ?? 0) > 0 ||
    _contradictsWinningTarget({ state, sequenceBeforeRead, result })
  );
}

/**
 * Serializes web session reads behind pending GoTrue reconciliation writes and
 * cleans dirty superseded sign-in state before returning a session snapshot.
 */
export async function readFencedWebSessionForAuth(
  state: AuthClientState,
): Promise<AuthSessionReadResult> {
  await _awaitWebMutationQueue(state);
  if (state.supersededWebSignInDirty) {
    const clean = await _cleanDirtyWebSessionBeforeRead(state);
    if (!clean) {
      return { kind: "unavailable" };
    }
  }
  if (JobSession.isTransitioning()) {
    return { kind: "unavailable" };
  }
  const sequenceBeforeRead = state.transitionSequence ?? 0;
  const queueBeforeRead = state.webMutationQueue;
  const result = await readLiveWebSession();
  if (
    _isReadStaleOrContaminated({
      state,
      sequenceBeforeRead,
      queueBeforeRead,
      result,
    })
  ) {
    return { kind: "unavailable" };
  }
  _recordConfirmedTarget({ state, sequenceBeforeRead, result });
  return result;
}
