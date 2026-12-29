/**
 * Bounded resnapshot retry helper for `bootstrap.ts` when incoming host events
 * skip sequence numbers or a snapshot request transiently fails.
 */

import { fetchValidatedHostSnapshot } from "./desktopHostRuntime";
import {
  applyHostSnapshot,
  getRetainedPartErrorCodesFromSnapshot,
} from "./hostEventReconciler";
import type {
  DesktopDiagnosticCode,
  HostReconcilerState,
} from "./hostEventReconciler";
import type {
  HostClosePayload,
  Part,
} from "$/platform/ipc/contracts/HostContracts";

/** Mutable resnapshot slice owned by an active desktop bootstrap session. */
export type DesktopResnapshotSession = {
  disposed: boolean;
  reconciler?: HostReconcilerState;
  pendingClose?: HostClosePayload;
  deferredGapClose?: HostClosePayload;
  hasDeferredGapAbout: boolean;
  partErrorCodes: Partial<Record<Part, DesktopDiagnosticCode>>;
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

function _flushDeferredGapIntents(session: DesktopResnapshotSession): void {
  if (session.deferredGapClose !== undefined) {
    session.pendingClose = session.deferredGapClose;
    session.deferredGapClose = undefined;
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

async function _attemptResnapshotFetch(
  session: DesktopResnapshotSession,
): Promise<ResnapshotOutcome> {
  if (!session.reconciler) {
    return "settled";
  }
  try {
    const previousLastSeq = session.reconciler.lastSeq;
    const freshSnapshot = await fetchValidatedHostSnapshot();
    if (session.disposed || !session.reconciler) {
      return "settled";
    }
    const result = applyHostSnapshot({
      state: session.reconciler,
      snapshot: freshSnapshot,
    });
    session.reconciler = result.state;
    session.partErrorCodes = getRetainedPartErrorCodesFromSnapshot({
      partErrorCodes: session.partErrorCodes,
      snapshot: result.state.snapshot,
    });
    if (!result.needsResnapshot) {
      session.resnapshotRetryCount = 0;
      _flushDeferredGapIntents(session);
      session.renderStart?.();
      return "settled";
    }
    session.renderStart?.();
    if (result.state.lastSeq > previousLastSeq) {
      session.resnapshotRetryCount = 0;
      return "immediate";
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
