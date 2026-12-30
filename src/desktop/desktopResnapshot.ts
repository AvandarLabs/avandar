/**
 * Bounded resnapshot retry and gap-event deferral helpers for `bootstrap.ts`
 * when incoming host events skip sequence numbers or snapshots fail.
 */

import { syncDesktopPartDiagnosticsFromSnapshot } from "./desktopDiagnostics";
import { fetchValidatedHostSnapshot } from "./desktopHostRuntime";
import {
  applyHostSnapshot,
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
  isResnapshotting: boolean;
  hasPendingResnapshot: boolean;
  resnapshotInFlight?: Promise<boolean>;
  resnapshotRetryCount: number;
  resnapshotTimer?: ReturnType<typeof setTimeout>;
  renderStart?: () => void;
  onDeferredAbout?: () => void;
};

type ResnapshotOutcome = "settled" | "immediate" | "backoff";

type ApplyResnapshotResultOptions = {
  session: DesktopResnapshotSession;
  previousLastSeq: number;
  previousPartsReceiptCount: number;
  previousSnapshot: HostSnapshot;
  result: ReturnType<typeof applyHostSnapshot>;
};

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

function _applyResnapshotResult(
  options: ApplyResnapshotResultOptions,
): ResnapshotOutcome {
  const {
    session,
    previousLastSeq,
    previousPartsReceiptCount,
    previousSnapshot,
    result,
  } = options;
  session.reconciler = result.state;
  const advanced = result.applied && result.state.lastSeq > previousLastSeq;
  const didReceiveAuthoritativeUpdate =
    result.applied &&
    result.state.partsReceiptCount > previousPartsReceiptCount;
  const reconciledStates = reconcilePartRetryStates({
    partRetryStates: session.partRetryStates,
    previousSnapshot,
    nextSnapshot: result.state.snapshot,
  });
  session.partRetryStates = reconcileRetryAttempts({
    attemptedRetryParts: session.attemptedRetryParts,
    partRetryStates: reconciledStates,
    nextSnapshot: result.state.snapshot,
    didReceiveAuthoritativeUpdate,
  });
  if (advanced || didReceiveAuthoritativeUpdate) {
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

async function _fetchAndApplyValidatedSnapshot(
  session: DesktopResnapshotSession,
): Promise<{ outcome: ResnapshotOutcome; progressed: boolean } | undefined> {
  const freshSnapshot = await fetchValidatedHostSnapshot();
  if (session.disposed || !session.reconciler) {
    return undefined;
  }
  const previousLastSeq = session.reconciler.lastSeq;
  const previousPartsReceiptCount = session.reconciler.partsReceiptCount;
  const previousSnapshot = session.reconciler.snapshot;
  const result = applyHostSnapshot({
    state: session.reconciler,
    snapshot: freshSnapshot,
  });
  const outcome = _applyResnapshotResult({
    session,
    previousLastSeq,
    previousPartsReceiptCount,
    previousSnapshot,
    result,
  });
  const progressed =
    result.applied &&
    (result.state.lastSeq > previousLastSeq ||
      result.state.partsReceiptCount > previousPartsReceiptCount);
  return { outcome, progressed };
}

async function _attemptResnapshotFetch(
  session: DesktopResnapshotSession,
): Promise<{ outcome: ResnapshotOutcome; progressed: boolean }> {
  if (!session.reconciler) {
    return { outcome: "settled", progressed: false };
  }
  try {
    const applied = await _fetchAndApplyValidatedSnapshot(session);
    if (!applied) {
      return { outcome: "settled", progressed: false };
    }
    if (applied.outcome !== "backoff") {
      return applied;
    }
  } catch {
    // Fall through to bounded backoff retry below.
  }
  session.resnapshotRetryCount += 1;
  return {
    outcome:
      session.resnapshotRetryCount <= MAX_RESNAPSHOT_RETRIES
        ? "backoff"
        : "settled",
    progressed: false,
  };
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
    attemptedRetryParts: new Set(),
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
  session.attemptedRetryParts.clear();
  session.isResnapshotting = false;
  session.hasPendingResnapshot = false;
  session.resnapshotInFlight = undefined;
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

async function _runSerializedRefreshPass(options: {
  session: DesktopResnapshotSession;
  startLastSeq: number;
  startPartsReceiptCount: number;
}): Promise<boolean> {
  const { session, startLastSeq, startPartsReceiptCount } = options;
  clearDesktopResnapshotTimer(session);
  session.isResnapshotting = true;
  const refreshPromise = (async (): Promise<boolean> => {
    try {
      await _fetchAndApplyValidatedSnapshot(session);
    } catch {
      return false;
    }
    if (session.disposed || !session.reconciler) {
      return false;
    }
    return (
      session.reconciler.lastSeq > startLastSeq ||
      session.reconciler.partsReceiptCount > startPartsReceiptCount
    );
  })();
  session.resnapshotInFlight = refreshPromise;
  try {
    return await refreshPromise;
  } finally {
    session.isResnapshotting = false;
    if (session.resnapshotInFlight === refreshPromise) {
      session.resnapshotInFlight = undefined;
    }
  }
}

/**
 * Runs one serialized snapshot refresh pass alongside gap resnapshots,
 * returning `true` when sequence or parts state advances and resuming any open
 * gap resnapshot afterward without losing deferred intents or settled closes.
 */
export async function requestDesktopSnapshotRefresh(
  session: DesktopResnapshotSession,
): Promise<boolean> {
  if (session.disposed || !session.reconciler) {
    return false;
  }
  const startLastSeq = session.reconciler.lastSeq;
  const startPartsReceiptCount = session.reconciler.partsReceiptCount;
  if (session.resnapshotInFlight !== undefined) {
    await session.resnapshotInFlight;
    if (session.disposed || !session.reconciler) {
      return false;
    }
    if (
      session.reconciler.lastSeq > startLastSeq ||
      session.reconciler.partsReceiptCount > startPartsReceiptCount
    ) {
      return true;
    }
    if (session.resnapshotInFlight !== undefined) {
      return await requestDesktopSnapshotRefresh(session);
    }
  }
  const progressed = await _runSerializedRefreshPass({
    session,
    startLastSeq,
    startPartsReceiptCount,
  });
  if (
    !session.disposed &&
    session.reconciler &&
    session.reconciler.resnapshotTargetSeq !== null
  ) {
    void runDesktopResnapshot(session);
  }
  return progressed;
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
  const attemptPromise = _attemptResnapshotFetch(session);
  const inFlightPromise = attemptPromise.then((result) => {
    return result.progressed;
  });
  session.resnapshotInFlight = inFlightPromise;
  try {
    outcome = (await attemptPromise).outcome;
  } finally {
    session.isResnapshotting = false;
    if (session.resnapshotInFlight === inFlightPromise) {
      session.resnapshotInFlight = undefined;
    }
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
