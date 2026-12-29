/**
 * Bounded resnapshot retry and gap-event deferral helpers for `bootstrap.ts`
 * when incoming host events skip sequence numbers or snapshots fail.
 */

import { syncDesktopPartDiagnosticsFromSnapshot } from "./desktopDiagnostics";
import { fetchValidatedHostSnapshot } from "./desktopHostRuntime";
import {
  applyHostSnapshot,
  reconcilePartRetryStates,
} from "./hostEventReconciler";
import type {
  HostClosePayload,
  HostEvent,
  HostSnapshot,
  Part,
} from "$/platform/ipc/contracts/HostContracts";
import type { PartRetryUiState } from "./desktopErrorClassification";
import type { HostReconcilerState } from "./hostEventReconciler";

/** Mutable resnapshot slice owned by an active desktop bootstrap session. */
export type DesktopResnapshotSession = {
  disposed: boolean;
  reconciler?: HostReconcilerState;
  pendingClose?: HostClosePayload;
  hasCloseReplyError: boolean;
  settledCloseIds: Set<number>;
  deferredGapClose?: HostClosePayload;
  hasDeferredGapAbout: boolean;
  partRetryStates: Partial<Record<Part, PartRetryUiState>>;
  isResnapshotting: boolean;
  hasPendingResnapshot: boolean;
  resnapshotRetryCount: number;
  resnapshotTimer?: ReturnType<typeof setTimeout>;
  renderStart?: () => void;
  onDeferredAbout?: () => void;
};

type ResnapshotOutcome = "settled" | "immediate" | "backoff";

const MAX_RESNAPSHOT_RETRIES = 3;
const RESNAPSHOT_BACKOFF_MS = 10;

/**
 * Applies an incoming close confirmation payload to `session`, ignoring IDs
 * already settled and deduplicating repeats for the active dialog so focus,
 * in-flight submission, and reply error state are preserved.
 */
export function applyClosePayloadToSession(options: {
  session: DesktopResnapshotSession;
  payload: HostClosePayload;
}): void {
  const { session, payload } = options;
  if (
    session.settledCloseIds.has(payload.id) ||
    session.pendingClose?.id === payload.id
  ) {
    return;
  }
  session.pendingClose = payload;
  session.hasCloseReplyError = false;
}

function _flushDeferredGapIntents(session: DesktopResnapshotSession): void {
  if (session.deferredGapClose !== undefined) {
    const deferredClose = session.deferredGapClose;
    session.deferredGapClose = undefined;
    applyClosePayloadToSession({ session, payload: deferredClose });
  }
  if (session.hasDeferredGapAbout) {
    session.hasDeferredGapAbout = false;
    session.onDeferredAbout?.();
  }
}

function _scheduleResnapshotRetry(session: DesktopResnapshotSession): void {
  if (
    session.disposed ||
    !session.reconciler ||
    session.reconciler.resnapshotTargetSeq === null ||
    session.resnapshotTimer !== undefined
  ) {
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

function _applyResnapshotResult(options: {
  session: DesktopResnapshotSession;
  previousLastSeq: number;
  previousSnapshot: HostSnapshot;
  result: ReturnType<typeof applyHostSnapshot>;
}): ResnapshotOutcome {
  const { session, previousLastSeq, previousSnapshot, result } = options;
  session.reconciler = result.state;
  const advanced = result.applied && result.state.lastSeq > previousLastSeq;
  session.partRetryStates = reconcilePartRetryStates({
    partRetryStates: session.partRetryStates,
    previousSnapshot,
    nextSnapshot: result.state.snapshot,
  });
  if (advanced) {
    syncDesktopPartDiagnosticsFromSnapshot(result.state.snapshot);
  }
  if (!result.needsResnapshot) {
    session.resnapshotRetryCount = 0;
    _flushDeferredGapIntents(session);
    session.renderStart?.();
    return "settled";
  }
  session.renderStart?.();
  if (advanced) {
    session.resnapshotRetryCount = 0;
    return "immediate";
  }
  return "backoff";
}

async function _attemptResnapshotFetch(
  session: DesktopResnapshotSession,
): Promise<ResnapshotOutcome> {
  if (!session.reconciler) {
    return "settled";
  }
  try {
    const previousLastSeq = session.reconciler.lastSeq;
    const previousSnapshot = session.reconciler.snapshot;
    const freshSnapshot = await fetchValidatedHostSnapshot();
    if (session.disposed || !session.reconciler) {
      return "settled";
    }
    const result = applyHostSnapshot({
      state: session.reconciler,
      snapshot: freshSnapshot,
    });
    const outcome = _applyResnapshotResult({
      session,
      previousLastSeq,
      previousSnapshot,
      result,
    });
    if (outcome !== "backoff") {
      return outcome;
    }
  } catch {
    // Fall through to bounded backoff retry below.
  }
  session.resnapshotRetryCount += 1;
  return session.resnapshotRetryCount <= MAX_RESNAPSHOT_RETRIES
    ? "backoff"
    : "settled";
}

/** Cancels any pending resnapshot backoff timer on `session`. */
export function clearDesktopResnapshotTimer(
  session: DesktopResnapshotSession,
): void {
  if (session.resnapshotTimer !== undefined) {
    clearTimeout(session.resnapshotTimer);
    session.resnapshotTimer = undefined;
  }
}

/** Creates default mutable fields for a fresh `DesktopResnapshotSession`. */
export function makeInitialResnapshotSession(
  onDeferredAbout: () => void,
): DesktopResnapshotSession {
  return {
    disposed: false,
    hasCloseReplyError: false,
    settledCloseIds: new Set(),
    hasDeferredGapAbout: false,
    partRetryStates: {},
    isResnapshotting: false,
    hasPendingResnapshot: false,
    resnapshotRetryCount: 0,
    onDeferredAbout,
  };
}

/** Resets all reconciler, close, retry, and resnapshot fields on `session`. */
export function resetDesktopResnapshotState(
  session: DesktopResnapshotSession,
): void {
  clearDesktopResnapshotTimer(session);
  session.reconciler = undefined;
  session.pendingClose = undefined;
  session.hasCloseReplyError = false;
  session.settledCloseIds.clear();
  session.deferredGapClose = undefined;
  session.hasDeferredGapAbout = false;
  session.isResnapshotting = false;
  session.hasPendingResnapshot = false;
  session.resnapshotRetryCount = 0;
  session.partRetryStates = {};
  session.renderStart = undefined;
}

/** Defers a gapped close or About event and starts or queues a resnapshot. */
export function deferGapEventAndResnapshot(options: {
  session: DesktopResnapshotSession;
  event: HostEvent;
}): void {
  const { session, event } = options;
  if (event.kind === "close") {
    if (
      !session.settledCloseIds.has(event.payload.id) &&
      session.pendingClose?.id !== event.payload.id
    ) {
      session.deferredGapClose = event.payload;
    }
  } else if (event.kind === "menu" && event.payload.action === "about") {
    session.hasDeferredGapAbout = true;
  }
  if (session.isResnapshotting) {
    session.hasPendingResnapshot = true;
    return;
  }
  if (session.resnapshotTimer === undefined) {
    session.resnapshotRetryCount = 0;
    void runDesktopResnapshot(session);
  }
}

/** Runs one bounded resnapshot fetch loop until the sequence gap closes. */
export async function runDesktopResnapshot(
  session: DesktopResnapshotSession,
): Promise<void> {
  if (session.disposed || session.isResnapshotting || !session.reconciler) {
    return;
  }
  clearDesktopResnapshotTimer(session);
  session.isResnapshotting = true;
  session.hasPendingResnapshot = false;
  let outcome: ResnapshotOutcome = "settled";
  try {
    outcome = await _attemptResnapshotFetch(session);
  } finally {
    session.isResnapshotting = false;
  }
  if (session.disposed || !session.reconciler) {
    return;
  }
  if (session.reconciler.resnapshotTargetSeq === null) {
    session.hasPendingResnapshot = false;
    return;
  }
  const retryPending =
    session.hasPendingResnapshot &&
    session.resnapshotRetryCount <= MAX_RESNAPSHOT_RETRIES;
  if (outcome === "immediate" || retryPending) {
    void runDesktopResnapshot(session);
  } else if (outcome === "backoff") {
    _scheduleResnapshotRetry(session);
  }
}
