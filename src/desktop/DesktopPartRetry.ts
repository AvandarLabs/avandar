import { DesktopDiagnostics } from "./DesktopDiagnostics";
import { DesktopErrorClassification } from "./DesktopErrorClassification";
import { DesktopHostRuntime } from "./DesktopHostRuntime";
import { DesktopResnapshot } from "./DesktopResnapshot";
import { HostEventReconciler } from "./HostEventReconciler";
import type {
  HostSnapshot,
  Part,
} from "$/platform/ipc/contracts/HostContracts";
import type { DesktopDiagnosticCode } from "./DesktopErrorClassification";
import type {
  DesktopResnapshotSession,
  PendingRetryAttempt,
} from "./desktopSession.types";
import type { HostReconcilerState } from "./HostEventReconciler";

/**
 * Session slice needed to run serialized per-part retries and status checks.
 */
export type DesktopPartRetrySession = DesktopResnapshotSession & {
  retryingParts: Set<Part>;
};

function _markPartStatusUnconfirmed(options: {
  session: DesktopPartRetrySession;
  part: Part;
}): void {
  const { session, part } = options;
  session.partRetryStates = {
    ...session.partRetryStates,
    [part]: {
      retryable: false,
      hasFailedAttempt: true,
      isStatusUnconfirmed: true,
    },
  };
  session.renderStart?.();
}

function _confirmSoleNoOpPartsEvent(options: {
  session: DesktopResnapshotSession;
  confirmableParts: Set<Part>;
  nextSnapshot: HostSnapshot;
}): void {
  const { session, confirmableParts, nextSnapshot } = options;
  if (
    session.pendingRetryAttempts.size === 1 &&
    session.pendingRetryConfirmations.size === 0
  ) {
    session.pendingRetryAttempts.forEach((attempt, onlyPart) => {
      if (nextSnapshot.parts[onlyPart] === "starting") {
        return;
      }
      if (!attempt.hadOverlap && !attempt.hadConcurrentResnapshot) {
        attempt.confirmedByUnambiguousEvent = true;
        confirmableParts.add(onlyPart);
      }
    });
    return;
  }
  if (
    session.pendingRetryAttempts.size === 0 &&
    session.pendingRetryConfirmations.size === 1
  ) {
    session.pendingRetryConfirmations.forEach((confirmation, onlyPart) => {
      if (nextSnapshot.parts[onlyPart] === "starting") {
        return;
      }
      if (!confirmation.hadOverlap) {
        session.pendingRetryConfirmations.delete(onlyPart);
        confirmableParts.add(onlyPart);
      }
    });
  }
}

function _beginRetryAttempt(options: {
  session: DesktopPartRetrySession;
  reconciler: HostReconcilerState;
  part: Part;
}): PendingRetryAttempt {
  const { session, reconciler, part } = options;
  const hadOverlap =
    session.retryingParts.size > 0 ||
    session.pendingRetryConfirmations.size > 0;
  if (hadOverlap) {
    session.pendingRetryAttempts.forEach((existing) => {
      existing.hadOverlap = true;
    });
    session.pendingRetryConfirmations.forEach((existing) => {
      existing.hadOverlap = true;
    });
  }
  const attempt: PendingRetryAttempt = {
    startLastSeq: reconciler.lastSeq,
    startPartVersion: reconciler.partVersions[part],
    hadOverlap,
    hadConcurrentResnapshot:
      session.resnapshotInFlight !== undefined ||
      reconciler.resnapshotTargetSeq !== undefined,
    confirmedByUnambiguousEvent: false,
    changedTargetPart: false,
  };
  session.pendingRetryAttempts.set(part, attempt);
  session.retryingParts.add(part);
  session.attemptedRetryParts.add(part);
  return attempt;
}

async function _reconcileAfterRetrySettlement(options: {
  session: DesktopPartRetrySession;
  part: Part;
  startLastSeq: number;
  hadOverlap: boolean;
}): Promise<void> {
  const { session, part, startLastSeq, hadOverlap } = options;
  session.pendingRetryConfirmations.set(part, {
    startLastSeq,
    ackSnapshotGeneration: session.snapshotRequestGeneration,
    hadOverlap,
  });
  await DesktopResnapshot.requestSnapshotRefresh(session);
  if (
    !session.disposed &&
    session.reconciler &&
    (session.reconciler.snapshot.parts[part] === "failed" ||
      session.reconciler.snapshot.parts[part] === "starting") &&
    session.pendingRetryConfirmations.has(part)
  ) {
    _markPartStatusUnconfirmed({ session, part });
  }
}

async function _reconcileRetryFailureAfterVersionChange(options: {
  session: DesktopPartRetrySession;
  part: Part;
  attempt: PendingRetryAttempt;
  diagnostic: {
    part: Part;
    code: DesktopDiagnosticCode;
    retryable: boolean;
  };
}): Promise<void> {
  const { session, part, attempt, diagnostic } = options;
  if (session.partRetryStates[part] === undefined) {
    DesktopDiagnostics.recordPartRetry(diagnostic);
    await _reconcileAfterRetrySettlement({
      session,
      part,
      startLastSeq: attempt.startLastSeq,
      hadOverlap: attempt.hadOverlap,
    });
  }
}

async function _recordRetryFailure(options: {
  session: DesktopPartRetrySession;
  part: Part;
  attempt: PendingRetryAttempt;
  error: unknown;
}): Promise<void> {
  const { session, part, attempt, error } = options;
  session.pendingRetryAttempts.delete(part);
  if (
    session.disposed ||
    !session.reconciler ||
    session.reconciler.snapshot.parts[part] !== "failed"
  ) {
    return;
  }
  const { code, retryable, isFailed } =
    DesktopErrorClassification.getPartRetryFailureFromError(error);
  const diagnostic = { part, code, retryable };
  if (code === "part_not_retryable" && isFailed === false) {
    DesktopDiagnostics.recordPartRetry(diagnostic);
    await _reconcileAfterRetrySettlement({
      session,
      part,
      startLastSeq: attempt.startLastSeq,
      hadOverlap: attempt.hadOverlap,
    });
    return;
  }
  if (session.reconciler.partVersions[part] !== attempt.startPartVersion) {
    await _reconcileRetryFailureAfterVersionChange({
      session,
      part,
      attempt,
      diagnostic,
    });
    return;
  }
  DesktopDiagnostics.recordPartRetry(diagnostic);
  session.pendingRetryConfirmations.delete(part);
  session.partRetryStates = {
    ...session.partRetryStates,
    [part]: { retryable, hasFailedAttempt: true },
  };
  session.renderStart?.();
}

function _collectPartsEventConfirmableParts(options: {
  session: DesktopResnapshotSession;
  previousSnapshot: HostSnapshot;
  nextSnapshot: HostSnapshot;
}): Set<Part> {
  const { session, previousSnapshot, nextSnapshot } = options;
  const changedParts = HostEventReconciler.getChangedParts({
    previousSnapshot,
    nextSnapshot,
  });
  const confirmableParts = new Set<Part>(changedParts);
  session.pendingRetryAttempts.forEach((attempt, part) => {
    if (nextSnapshot.parts[part] !== "failed" || changedParts.includes(part)) {
      attempt.changedTargetPart = true;
    }
  });
  session.pendingRetryConfirmations.forEach((_, part) => {
    if (
      nextSnapshot.parts[part] !== "starting" &&
      (nextSnapshot.parts[part] !== "failed" || changedParts.includes(part))
    ) {
      session.pendingRetryConfirmations.delete(part);
    }
  });
  if (changedParts.length === 0) {
    _confirmSoleNoOpPartsEvent({ session, confirmableParts, nextSnapshot });
  }
  return confirmableParts;
}

function _wasResolvedDuringRetry(options: {
  snapshot: HostSnapshot;
  part: Part;
  attempt: PendingRetryAttempt;
}): boolean {
  const { snapshot, part, attempt } = options;
  return (
    snapshot.parts[part] === "ready" ||
    snapshot.parts[part] === "inactive" ||
    (snapshot.parts[part] === "failed" && attempt.confirmedByUnambiguousEvent)
  );
}

async function _retryPart(options: {
  session: DesktopPartRetrySession;
  part: Part;
}): Promise<void> {
  const { session, part } = options;
  const reconciler = session.reconciler;
  if (session.disposed || !reconciler || session.retryingParts.has(part)) {
    return;
  }
  const retryState = session.partRetryStates[part];
  if (
    !HostEventReconciler.isPartRetryable({
      snapshot: reconciler.snapshot,
      part,
      retryState,
    })
  ) {
    return;
  }
  const attempt = _beginRetryAttempt({ session, reconciler, part });
  try {
    await DesktopHostRuntime.invokeHostPartRetry(part);
    session.pendingRetryAttempts.delete(part);
    if (session.disposed || !session.reconciler) {
      return;
    }
    const { snapshot } = session.reconciler;
    if (_wasResolvedDuringRetry({ snapshot, part, attempt })) {
      return;
    }
    await _reconcileAfterRetrySettlement({
      session,
      part,
      startLastSeq: attempt.startLastSeq,
      hadOverlap: attempt.hadOverlap,
    });
  } catch (error) {
    await _recordRetryFailure({ session, part, attempt, error });
  } finally {
    session.pendingRetryAttempts.delete(part);
    session.retryingParts.delete(part);
  }
}

async function _refreshPartStatus(options: {
  session: DesktopPartRetrySession;
  part: Part;
}): Promise<void> {
  const { session, part } = options;
  if (
    session.disposed ||
    !session.reconciler ||
    session.retryingParts.has(part)
  ) {
    return;
  }
  session.retryingParts.add(part);
  try {
    await DesktopResnapshot.requestSnapshotRefresh(session);
  } finally {
    session.retryingParts.delete(part);
  }
}

/**
 * Orchestrates serialized per-part retries, unambiguous event attribution, and
 * post-retry status refreshes for desktop bootstrap sessions.
 *
 * Used by `startDesktop` to reconcile lost retry events, `is_failed: false`
 * rejections, and unconfirmed retry states.
 */
export const DesktopPartRetry = {
  /**
   * Collects parts confirmed by an incoming `parts` event and updates in-flight
   * retry tracking without attributing unrelated changes to other subsystems.
   */
  collectPartsEventConfirmableParts: _collectPartsEventConfirmableParts,
  /**
   * Retries one failed desktop subsystem and reconciles its outcome through a
   * post-acknowledgement snapshot refresh whenever the result is ambiguous.
   */
  retryPart: _retryPart,
  /**
   * Refreshes desktop subsystem readiness via a serialized `host_snapshot` call
   * without invoking `host_retry`, guarded against concurrent retries per part.
   */
  refreshPartStatus: _refreshPartStatus,
} as const;
