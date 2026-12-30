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
  const sequenceBeforeRead = state.transitionSequence ?? 0;
  const result = await readLiveWebSession();
  if (
    state.supersededWebSignInDirty ||
    (state.transitionSequence ?? 0) !== sequenceBeforeRead
  ) {
    return { kind: "unavailable" };
  }
  _recordConfirmedTarget({ state, sequenceBeforeRead, result });
  return result;
}
