/** Bounded resnapshot retry and gap-event deferral helpers for bootstrap. */

import { syncDesktopPartDiagnosticsFromSnapshot } from "./desktopDiagnostics";
import { fetchValidatedHostSnapshot } from "./desktopHostRuntime";
import {
  applyHostSnapshot,
  getChangedParts,
  reconcilePartRetryStates,
  reconcileRetryAttempts,
} from "./hostEventReconciler";
import type {
  HostClosePayload,
  HostEvent,
  HostSnapshot,
  Part,
} from "$/platform/ipc/contracts/HostContracts";
import type { PartRetryUiState } from "./desktopErrorClassification";
import type { HostReconcilerState } from "./hostEventReconciler";

/** Per-part tracking for an in-flight `host_retry` before settlement. */
export type PendingRetryAttempt = {
  startLastSeq: number;
  startPartVersion: number;
  hadOverlap: boolean;
  hadConcurrentResnapshot: boolean;
  confirmedByUnambiguousEvent: boolean;
  changedTargetPart: boolean;
};

/** Post-acknowledgement confirmation barrier for one settled retry. */
export type PendingRetryConfirmation = {
  startLastSeq: number;
  ackSnapshotGeneration: number;
  hadOverlap: boolean;
};

/** Outcome returned by a serialized desktop snapshot refresh pass. */
export type DesktopSnapshotRefreshResult = {
  succeeded: boolean;
  snapshotSeq?: number;
};

/** Mutable resnapshot slice owned by an active desktop bootstrap session. */
export type DesktopResnapshotSession = {
  disposed: boolean;
  reconciler?: HostReconcilerState;
  pendingClose?: HostClosePayload;
  hasCloseReplyError: boolean;
  settledCloseIds: Set<number>;
  deferredGapClose?: HostClosePayload;
  hasDeferredGapAbout: boolean;
  attemptedRetryParts: Set<Part>;
  partRetryStates: Partial<Record<Part, PartRetryUiState>>;
  pendingRetryAttempts: Map<Part, PendingRetryAttempt>;
  pendingRetryConfirmations: Map<Part, PendingRetryConfirmation>;
  snapshotRequestGeneration: number;
  inFlightSnapshotGeneration?: number;
  isResnapshotting: boolean;
  hasPendingResnapshot: boolean;
  resnapshotInFlight?: Promise<DesktopSnapshotRefreshResult>;
  resnapshotRetryCount: number;
  resnapshotTimer?: ReturnType<typeof setTimeout>;
  renderStart?: () => void;
  onDeferredAbout?: () => void;
};

type ResnapshotOutcome = "settled" | "immediate" | "backoff";

type SnapshotPassResult = {
  outcome: ResnapshotOutcome;
  refreshResult: DesktopSnapshotRefreshResult;
};

type AppliedSnapshotContext = {
  session: DesktopResnapshotSession;
  previousSnapshot: HostSnapshot;
  nextSnapshot: HostSnapshot;
  fetchGeneration: number;
};

const MAX_RESNAPSHOT_RETRIES = 3;
const RESNAPSHOT_BACKOFF_MS = 10;

const RESET_RESNAPSHOT_SCALARS = {
  reconciler: undefined,
  pendingClose: undefined,
  hasCloseReplyError: false,
  deferredGapClose: undefined,
  hasDeferredGapAbout: false,
  snapshotRequestGeneration: 0,
  inFlightSnapshotGeneration: undefined,
  isResnapshotting: false,
  hasPendingResnapshot: false,
  resnapshotInFlight: undefined,
  resnapshotRetryCount: 0,
  renderStart: undefined,
};

function _clearResnapshotTimer(session: DesktopResnapshotSession): void {
  if (session.resnapshotTimer !== undefined) {
    clearTimeout(session.resnapshotTimer);
    session.resnapshotTimer = undefined;
  }
}

/** Applies a close payload to `session`, ignoring settled and duplicate IDs. */
export function applyClosePayloadToSession(options: {
  session: DesktopResnapshotSession;
  payload: HostClosePayload;
}): void {
  const { session, payload } = options;
  const id = payload.id;
  if (session.settledCloseIds.has(id) || session.pendingClose?.id === id) {
    return;
  }
  session.pendingClose = payload;
  session.hasCloseReplyError = false;
}

function _flushDeferredGapIntents(session: DesktopResnapshotSession): void {
  if (session.deferredGapClose !== undefined) {
    const payload = session.deferredGapClose;
    session.deferredGapClose = undefined;
    applyClosePayloadToSession({ session, payload });
  }
  if (session.hasDeferredGapAbout) {
    session.hasDeferredGapAbout = false;
    session.onDeferredAbout?.();
  }
}

function _scheduleResnapshotRetry(session: DesktopResnapshotSession): void {
  if (session.resnapshotTimer !== undefined) {
    return;
  }
  const attempt = Math.max(session.resnapshotRetryCount, 1);
  session.resnapshotTimer = setTimeout(() => {
    session.resnapshotTimer = undefined;
    if (!session.disposed) {
      void runDesktopResnapshot(session);
    }
  }, RESNAPSHOT_BACKOFF_MS * attempt);
}

function _collectSnapshotConfirmableParts(options: AppliedSnapshotContext): {
  confirmableParts: Set<Part>;
  hasPartChanges: boolean;
} {
  const { session, previousSnapshot, nextSnapshot, fetchGeneration } = options;
  const changedParts = getChangedParts({ previousSnapshot, nextSnapshot });
  const confirmableParts = new Set<Part>(changedParts);
  session.pendingRetryAttempts.forEach((attempt, part) => {
    if (
      nextSnapshot.parts[part] !== "failed" ||
      (changedParts.includes(part) && !attempt.hadConcurrentResnapshot)
    ) {
      attempt.changedTargetPart = true;
    }
  });
  session.pendingRetryConfirmations.forEach((confirmation, part) => {
    if (nextSnapshot.parts[part] !== "failed" || changedParts.includes(part)) {
      session.pendingRetryConfirmations.delete(part);
    } else if (
      fetchGeneration > confirmation.ackSnapshotGeneration &&
      nextSnapshot.seq > confirmation.startLastSeq
    ) {
      confirmableParts.add(part);
      session.pendingRetryConfirmations.delete(part);
    }
  });
  return { confirmableParts, hasPartChanges: changedParts.length > 0 };
}

function _reconcileAppliedSnapshot(options: AppliedSnapshotContext): boolean {
  const { session, previousSnapshot, nextSnapshot } = options;
  const { confirmableParts, hasPartChanges } =
    _collectSnapshotConfirmableParts(options);
  session.partRetryStates = reconcileRetryAttempts({
    attemptedRetryParts: session.attemptedRetryParts,
    partRetryStates: reconcilePartRetryStates({
      partRetryStates: session.partRetryStates,
      previousSnapshot,
      nextSnapshot,
    }),
    nextSnapshot,
    confirmableParts,
  });
  return hasPartChanges;
}

function _applyResnapshotResult(options: {
  session: DesktopResnapshotSession;
  previousSnapshot: HostSnapshot;
  fetchGeneration: number;
  result: ReturnType<typeof applyHostSnapshot>;
}): ResnapshotOutcome {
  const { session, previousSnapshot, fetchGeneration, result } = options;
  session.reconciler = result.state;
  const nextSnapshot = result.state.snapshot;
  const advanced =
    result.applied && result.state.lastSeq > previousSnapshot.seq;
  if (result.applied) {
    const hasPartChanges = _reconcileAppliedSnapshot({
      session,
      previousSnapshot,
      nextSnapshot,
      fetchGeneration,
    });
    if (advanced || hasPartChanges) {
      syncDesktopPartDiagnosticsFromSnapshot(nextSnapshot);
    }
  }
  const outcome: ResnapshotOutcome = !result.needsResnapshot
    ? "settled"
    : advanced
      ? "immediate"
      : "backoff";
  if (outcome !== "backoff") {
    session.resnapshotRetryCount = 0;
  }
  if (outcome === "settled") {
    _flushDeferredGapIntents(session);
  }
  session.renderStart?.();
  return outcome;
}

async function _executeSnapshotFetch(options: {
  session: DesktopResnapshotSession;
  fetchGeneration: number;
}): Promise<SnapshotPassResult> {
  const { session, fetchGeneration } = options;
  try {
    const freshSnapshot = await fetchValidatedHostSnapshot();
    if (session.disposed || !session.reconciler) {
      return { outcome: "settled", refreshResult: { succeeded: false } };
    }
    const result = applyHostSnapshot({
      state: session.reconciler,
      snapshot: freshSnapshot,
    });
    const outcome = _applyResnapshotResult({
      session,
      previousSnapshot: session.reconciler.snapshot,
      fetchGeneration,
      result,
    });
    const snapshotSeq = result.state.snapshot.seq;
    return { outcome, refreshResult: { succeeded: true, snapshotSeq } };
  } catch {
    return { outcome: "backoff", refreshResult: { succeeded: false } };
  }
}

async function _runSnapshotFetchPass(
  session: DesktopResnapshotSession,
): Promise<SnapshotPassResult> {
  _clearResnapshotTimer(session);
  session.isResnapshotting = true;
  session.pendingRetryAttempts.forEach((attempt) => {
    attempt.hadConcurrentResnapshot = true;
  });
  session.snapshotRequestGeneration += 1;
  const fetchGeneration = session.snapshotRequestGeneration;
  session.inFlightSnapshotGeneration = fetchGeneration;
  const passPromise = _executeSnapshotFetch({ session, fetchGeneration });
  const inFlightPromise = passPromise.then((pass) => {
    return pass.refreshResult;
  });
  session.resnapshotInFlight = inFlightPromise;
  try {
    return await passPromise;
  } finally {
    session.isResnapshotting = false;
    if (session.resnapshotInFlight === inFlightPromise) {
      session.resnapshotInFlight = undefined;
      session.inFlightSnapshotGeneration = undefined;
    }
  }
}

/** Creates default mutable fields for a fresh `DesktopResnapshotSession`. */
export function makeInitialResnapshotSession(
  onDeferredAbout: () => void,
): DesktopResnapshotSession {
  return {
    disposed: false,
    ...RESET_RESNAPSHOT_SCALARS,
    settledCloseIds: new Set(),
    attemptedRetryParts: new Set(),
    partRetryStates: {},
    pendingRetryAttempts: new Map(),
    pendingRetryConfirmations: new Map(),
    onDeferredAbout,
  };
}

/** Resets all reconciler, close, retry, and resnapshot fields on `session`. */
export function resetDesktopResnapshotState(
  session: DesktopResnapshotSession,
): void {
  _clearResnapshotTimer(session);
  session.settledCloseIds.clear();
  session.attemptedRetryParts.clear();
  session.pendingRetryAttempts.clear();
  session.pendingRetryConfirmations.clear();
  Object.assign(session, RESET_RESNAPSHOT_SCALARS, { partRetryStates: {} });
}

/** Defers a gapped close or About event and starts or queues a resnapshot. */
export function deferGapEventAndResnapshot(options: {
  session: DesktopResnapshotSession;
  event: HostEvent;
}): void {
  const { session, event } = options;
  if (
    event.kind === "close" &&
    !session.settledCloseIds.has(event.payload.id) &&
    session.pendingClose?.id !== event.payload.id
  ) {
    session.deferredGapClose = event.payload;
  } else if (event.kind === "menu" && event.payload.action === "about") {
    session.hasDeferredGapAbout = true;
  }
  if (session.isResnapshotting) {
    session.hasPendingResnapshot = true;
  } else if (session.resnapshotTimer === undefined) {
    session.resnapshotRetryCount = 0;
    void runDesktopResnapshot(session);
  }
}

/**
 * Runs a serialized snapshot refresh strictly after the caller's generation
 * barrier, coalescing only reads started at or after that barrier.
 */
export async function requestDesktopSnapshotRefresh(
  session: DesktopResnapshotSession,
): Promise<DesktopSnapshotRefreshResult> {
  if (session.disposed || !session.reconciler) {
    return { succeeded: false };
  }
  const requiredGeneration = session.snapshotRequestGeneration + 1;
  while (session.resnapshotInFlight !== undefined) {
    const inFlightGeneration = session.inFlightSnapshotGeneration ?? 0;
    const result = await session.resnapshotInFlight;
    if (session.disposed || !session.reconciler) {
      return { succeeded: false };
    }
    if (inFlightGeneration >= requiredGeneration) {
      return result;
    }
  }
  const { refreshResult } = await _runSnapshotFetchPass(session);
  if (
    !session.disposed &&
    session.reconciler &&
    session.reconciler.resnapshotTargetSeq !== null
  ) {
    void runDesktopResnapshot(session);
  }
  return refreshResult;
}

/** Runs one bounded resnapshot fetch loop until the sequence gap closes. */
export async function runDesktopResnapshot(
  session: DesktopResnapshotSession,
): Promise<void> {
  if (session.disposed || session.isResnapshotting || !session.reconciler) {
    return;
  }
  session.hasPendingResnapshot = false;
  const { outcome } = await _runSnapshotFetchPass(session);
  if (
    session.disposed ||
    !session.reconciler ||
    session.reconciler.resnapshotTargetSeq === null
  ) {
    session.hasPendingResnapshot = false;
    return;
  }
  if (outcome === "backoff") {
    session.resnapshotRetryCount += 1;
  }
  const withinLimit = session.resnapshotRetryCount <= MAX_RESNAPSHOT_RETRIES;
  if (
    outcome === "immediate" ||
    (session.hasPendingResnapshot && withinLimit)
  ) {
    void runDesktopResnapshot(session);
  } else if (outcome === "backoff" && withinLimit) {
    _scheduleResnapshotRetry(session);
  }
}
