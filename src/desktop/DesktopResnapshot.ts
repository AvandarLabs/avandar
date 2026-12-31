import { noop } from "@avandar/utils";
import { match } from "ts-pattern";
import { DesktopAccount } from "./DesktopAccount";
import { DesktopDiagnostics } from "./DesktopDiagnostics";
import { DesktopHostRuntime } from "./DesktopHostRuntime";
import { HostEventReconciler } from "./HostEventReconciler";
import type {
  HostClosePayload,
  HostEvent,
  HostSnapshot,
  Part,
} from "$/platform/ipc/contracts/HostContracts";
import type { DesktopResnapshotSession } from "./desktopSession.types";

type ResnapshotOutcome = "settled" | "immediate" | "backoff";

type AppliedSnapshotContext = {
  session: DesktopResnapshotSession;
  previousSnapshot: HostSnapshot;
  nextSnapshot: HostSnapshot;
  fetchGeneration: number;
  fetchedSeq: number;
};

type ApplyResnapshotResultOptions = {
  session: DesktopResnapshotSession;
  previousSnapshot: HostSnapshot;
  fetchGeneration: number;
  fetchedSeq: number;
  result: ReturnType<typeof HostEventReconciler.applySnapshot>;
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

function _applyClosePayloadToSession(options: {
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
    _applyClosePayloadToSession({ session, payload });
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
      void _run(session);
    }
  }, RESNAPSHOT_BACKOFF_MS * attempt);
}

function _collectSnapshotConfirmableParts(options: AppliedSnapshotContext): {
  confirmableParts: Set<Part>;
  hasPartChanges: boolean;
} {
  const {
    session,
    previousSnapshot,
    nextSnapshot,
    fetchGeneration,
    fetchedSeq,
  } = options;
  const changedParts = HostEventReconciler.getChangedParts({
    previousSnapshot,
    nextSnapshot,
  });
  const confirmableParts = new Set<Part>(changedParts);
  session.pendingRetryAttempts.forEach((_, part) => {
    if (nextSnapshot.parts[part] === "failed") {
      confirmableParts.delete(part);
    }
  });
  session.pendingRetryConfirmations.forEach((confirmation, part) => {
    match(nextSnapshot.parts[part])
      .with("starting", () => {
        confirmableParts.delete(part);
      })
      .with("ready", "inactive", () => {
        session.pendingRetryConfirmations.delete(part);
      })
      .with("failed", () => {
        if (
          fetchGeneration > confirmation.ackSnapshotGeneration &&
          fetchedSeq > confirmation.startLastSeq
        ) {
          confirmableParts.add(part);
          session.pendingRetryConfirmations.delete(part);
        } else {
          confirmableParts.delete(part);
        }
      })
      .exhaustive();
  });
  return { confirmableParts, hasPartChanges: changedParts.length > 0 };
}

function _reconcileAppliedSnapshot(options: AppliedSnapshotContext): boolean {
  const { session, previousSnapshot, nextSnapshot } = options;
  const { confirmableParts, hasPartChanges } =
    _collectSnapshotConfirmableParts(options);
  const reconciled = HostEventReconciler.reconcileRetryAttempts({
    attemptedRetryParts: session.attemptedRetryParts,
    partRetryStates: HostEventReconciler.reconcilePartRetryStates({
      partRetryStates: session.partRetryStates,
      previousSnapshot,
      nextSnapshot,
    }),
    nextSnapshot,
    confirmableParts,
  });
  session.partRetryStates = reconciled.partRetryStates;
  session.attemptedRetryParts = reconciled.attemptedRetryParts;
  return hasPartChanges;
}

function _applyResnapshotResult(
  options: ApplyResnapshotResultOptions,
): ResnapshotOutcome {
  const { session, previousSnapshot, fetchGeneration, fetchedSeq, result } =
    options;
  session.reconciler = result.state;
  const nextSnapshot = result.state.snapshot;
  const advanced =
    result.applied && result.state.lastSeq > previousSnapshot.seq;
  const hasPartChanges = _reconcileAppliedSnapshot({
    session,
    previousSnapshot,
    nextSnapshot,
    fetchGeneration,
    fetchedSeq,
  });
  if (advanced || hasPartChanges) {
    DesktopDiagnostics.syncPartsFromSnapshot(nextSnapshot);
  }
  // The skipped events may include a change of the session.
  const accountSeq = session.account.session?.seq;
  if (advanced && (accountSeq === undefined || accountSeq < nextSnapshot.seq)) {
    void DesktopAccount.refresh(session);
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
}): Promise<ResnapshotOutcome> {
  const { session, fetchGeneration } = options;
  try {
    const freshSnapshot = await DesktopHostRuntime.fetchValidatedHostSnapshot();
    if (session.disposed || !session.reconciler) {
      return "settled";
    }
    const result = HostEventReconciler.applySnapshot({
      state: session.reconciler,
      snapshot: freshSnapshot,
    });
    return _applyResnapshotResult({
      session,
      previousSnapshot: session.reconciler.snapshot,
      fetchGeneration,
      fetchedSeq: freshSnapshot.seq,
      result,
    });
  } catch {
    return "backoff";
  }
}

async function _runSnapshotFetchPass(
  session: DesktopResnapshotSession,
): Promise<ResnapshotOutcome> {
  _clearResnapshotTimer(session);
  session.isResnapshotting = true;
  session.pendingRetryAttempts.forEach((attempt) => {
    attempt.hadConcurrentResnapshot = true;
  });
  session.snapshotRequestGeneration += 1;
  const fetchGeneration = session.snapshotRequestGeneration;
  session.inFlightSnapshotGeneration = fetchGeneration;
  const passPromise = _executeSnapshotFetch({ session, fetchGeneration });
  const inFlightPromise = passPromise.then(() => {
    return undefined;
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

function _makeInitialSession(
  onDeferredAbout: () => void,
): DesktopResnapshotSession {
  return {
    disposed: false,
    ...RESET_RESNAPSHOT_SCALARS,
    account: DesktopAccount.makeInitialState(),
    isReadingAccount: false,
    isAccountReadWanted: false,
    settledCloseIds: new Set(),
    attemptedRetryParts: new Set(),
    partRetryStates: {},
    pendingRetryAttempts: new Map(),
    pendingRetryConfirmations: new Map(),
    onDeferredAbout,
  };
}

function _resetState(session: DesktopResnapshotSession): void {
  _clearResnapshotTimer(session);
  session.settledCloseIds.clear();
  session.attemptedRetryParts.clear();
  session.pendingRetryAttempts.clear();
  session.pendingRetryConfirmations.clear();
  Object.assign(session, RESET_RESNAPSHOT_SCALARS, {
    partRetryStates: {},
    account: DesktopAccount.makeInitialState(),
  });
}

function _deferGapEventAndResnapshot(options: {
  session: DesktopResnapshotSession;
  event: HostEvent;
}): void {
  const { session, event } = options;
  match(event)
    .with({ kind: "close" }, (closeEvent) => {
      if (
        !session.settledCloseIds.has(closeEvent.payload.id) &&
        session.pendingClose?.id !== closeEvent.payload.id
      ) {
        session.deferredGapClose = closeEvent.payload;
      }
    })
    .with({ kind: "menu" }, (menuEvent) => {
      if (menuEvent.payload.action === "about") {
        session.hasDeferredGapAbout = true;
      }
    })
    .with({ kind: "parts" }, { kind: "session" }, noop)
    .exhaustive();
  void DesktopAccount.refresh(session);
  if (session.isResnapshotting) {
    session.hasPendingResnapshot = true;
  } else if (session.resnapshotTimer === undefined) {
    session.resnapshotRetryCount = 0;
    void _run(session);
  }
}

async function _requestSnapshotRefresh(
  session: DesktopResnapshotSession,
): Promise<void> {
  if (session.disposed || !session.reconciler) {
    return;
  }
  const requiredGeneration = session.snapshotRequestGeneration + 1;
  while (session.resnapshotInFlight !== undefined) {
    const inFlightGeneration = session.inFlightSnapshotGeneration ?? 0;
    await session.resnapshotInFlight;
    if (session.disposed || !session.reconciler) {
      return;
    }
    if (inFlightGeneration >= requiredGeneration) {
      return;
    }
  }
  await _runSnapshotFetchPass(session);
  if (
    !session.disposed &&
    session.reconciler &&
    session.reconciler.resnapshotTargetSeq !== undefined
  ) {
    void _run(session);
  }
}

async function _run(session: DesktopResnapshotSession): Promise<void> {
  if (session.disposed || session.isResnapshotting || !session.reconciler) {
    return;
  }
  session.hasPendingResnapshot = false;
  const outcome = await _runSnapshotFetchPass(session);
  if (
    session.disposed ||
    !session.reconciler ||
    session.reconciler.resnapshotTargetSeq === undefined
  ) {
    session.hasPendingResnapshot = false;
    return;
  }
  match(outcome)
    .with("settled", () => {
      if (session.hasPendingResnapshot) {
        void _run(session);
      }
    })
    .with("immediate", () => {
      void _run(session);
    })
    .with("backoff", () => {
      session.resnapshotRetryCount += 1;
      if (session.resnapshotRetryCount > MAX_RESNAPSHOT_RETRIES) {
        return;
      }
      if (session.hasPendingResnapshot) {
        void _run(session);
      } else {
        _scheduleResnapshotRetry(session);
      }
    })
    .exhaustive();
}

/**
 * Bounded resnapshot retry and gap-event deferral controller for desktop
 * bootstrap sessions.
 */
export const DesktopResnapshot = {
  /**
   * Applies a close payload to `session`, ignoring settled and duplicate IDs.
   */
  applyClosePayloadToSession: _applyClosePayloadToSession,
  /** Creates default mutable fields for a fresh `DesktopResnapshotSession`. */
  makeInitialSession: _makeInitialSession,
  /**
   * Resets all reconciler, close, retry, and resnapshot fields on `session`.
   */
  resetState: _resetState,
  /** Defers a gapped close or About event and reads both snapshots again. */
  deferGapEventAndResnapshot: _deferGapEventAndResnapshot,
  /**
   * Runs a serialized snapshot refresh strictly after the caller's generation
   * barrier, coalescing only reads started at or after that barrier.
   */
  requestSnapshotRefresh: _requestSnapshotRefresh,
  /** Runs one bounded resnapshot fetch loop until the sequence gap closes. */
  run: _run,
} as const;
