/**
 * Per-part desktop retry and status-refresh orchestration used by
 * `bootstrap.ts` to reconcile lost retry events, `is_failed: false`
 * rejections, and unconfirmed retry states.
 */

import { recordDesktopPartRetryDiagnostic } from "./desktopDiagnostics";
import { getPartRetryFailureFromError } from "./desktopErrorClassification";
import { invokeHostPartRetry } from "./desktopHostRuntime";
import { requestDesktopSnapshotRefresh } from "./desktopResnapshot";
import { isPartRetryable } from "./hostEventReconciler";
import type { Part } from "$/platform/ipc/contracts/HostContracts";
import type { DesktopResnapshotSession } from "./desktopResnapshot";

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

async function _reconcileAfterMissingPartsReceipt(options: {
  session: DesktopPartRetrySession;
  part: Part;
  baselineReceiptCount: number;
}): Promise<void> {
  const { session, part, baselineReceiptCount } = options;
  await requestDesktopSnapshotRefresh(session);
  if (session.disposed || !session.reconciler) {
    return;
  }
  if (
    session.reconciler.partsReceiptCount === baselineReceiptCount &&
    session.reconciler.snapshot.parts[part] === "failed"
  ) {
    _markPartStatusUnconfirmed({ session, part });
  }
}

async function _recordRetryFailure(options: {
  session: DesktopPartRetrySession;
  part: Part;
  startPartVersion: number;
  error: unknown;
}): Promise<void> {
  const { session, part, startPartVersion, error } = options;
  if (
    session.disposed ||
    !session.reconciler ||
    session.reconciler.snapshot.parts[part] !== "failed" ||
    session.reconciler.partVersions[part] !== startPartVersion
  ) {
    return;
  }
  const failure = getPartRetryFailureFromError(error);
  recordDesktopPartRetryDiagnostic({
    part,
    code: failure.code,
    retryable: failure.retryable,
  });
  if (failure.code === "part_not_retryable" && failure.isFailed === false) {
    await _reconcileAfterMissingPartsReceipt({
      session,
      part,
      baselineReceiptCount: session.reconciler.partsReceiptCount,
    });
    return;
  }
  session.partRetryStates = {
    ...session.partRetryStates,
    [part]: { retryable: failure.retryable, hasFailedAttempt: true },
  };
  session.renderStart?.();
}

/**
 * Retries one failed desktop subsystem and reconciles its outcome through a
 * serialized snapshot refresh if the follow-up `parts` event does not arrive.
 */
export async function retryDesktopPart(options: {
  session: DesktopPartRetrySession;
  part: Part;
}): Promise<void> {
  const { session, part } = options;
  const reconciler = session.reconciler;
  if (session.disposed || !reconciler || session.retryingParts.has(part)) {
    return;
  }
  const retryState = session.partRetryStates[part];
  if (!isPartRetryable({ snapshot: reconciler.snapshot, part, retryState })) {
    return;
  }
  const startPartVersion = reconciler.partVersions[part];
  const startPartsReceiptCount = reconciler.partsReceiptCount;
  session.retryingParts.add(part);
  session.attemptedRetryParts.add(part);
  try {
    await invokeHostPartRetry(part);
    if (session.disposed || !session.reconciler) {
      return;
    }
    if (session.reconciler.partsReceiptCount === startPartsReceiptCount) {
      await _reconcileAfterMissingPartsReceipt({
        session,
        part,
        baselineReceiptCount: startPartsReceiptCount,
      });
    }
  } catch (error) {
    await _recordRetryFailure({ session, part, startPartVersion, error });
  } finally {
    session.retryingParts.delete(part);
  }
}

/**
 * Refreshes desktop subsystem readiness via a serialized `host_snapshot` call
 * without invoking `host_retry`, guarded against concurrent retries per part.
 */
export async function refreshDesktopPartStatus(options: {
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
    await requestDesktopSnapshotRefresh(session);
  } finally {
    session.retryingParts.delete(part);
  }
}
