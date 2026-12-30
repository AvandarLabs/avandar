import { match } from "ts-pattern";
import { HostContracts, PARTS } from "$/platform/ipc/contracts/HostContracts";
import type {
  HostError,
  HostEvent,
  HostParts,
  HostPartsPayload,
  HostSequenceAction,
  HostSnapshot,
  Part,
} from "$/platform/ipc/contracts/HostContracts";
import type { PartRetryUiState } from "./DesktopErrorClassification";

/** Sequence reconciliation state for the renderer host event subscriber. */
export type HostReconcilerState = {
  snapshot: HostSnapshot;
  lastSeq: number;
  resnapshotTargetSeq?: number;
  partVersions: Record<Part, number>;
};

function _areHostErrorsEqual(options: {
  left?: HostError;
  right?: HostError;
}): boolean {
  const { left, right } = options;
  if (left === right) {
    return true;
  }
  if (!left || !right) {
    return false;
  }
  if (left.code !== right.code || left.retryable !== right.retryable) {
    return false;
  }
  const leftKeys = Object.keys(left.details);
  const rightKeys = Object.keys(right.details);
  if (leftKeys.length !== rightKeys.length) {
    return false;
  }
  return leftKeys.every((key) => {
    return (
      Object.hasOwn(right.details, key) &&
      left.details[key] === right.details[key]
    );
  });
}

function _didPartChange(options: {
  previousSnapshot: HostSnapshot;
  nextSnapshot: HostSnapshot;
  part: Part;
}): boolean {
  const { previousSnapshot, nextSnapshot, part } = options;
  return (
    previousSnapshot.parts[part] !== nextSnapshot.parts[part] ||
    !_areHostErrorsEqual({
      left: previousSnapshot.partErrors?.[part],
      right: nextSnapshot.partErrors?.[part],
    })
  );
}

function _advancePartVersions(options: {
  previousVersions: Record<Part, number>;
  previousSnapshot: HostSnapshot;
  nextSnapshot: HostSnapshot;
}): Record<Part, number> {
  const { previousVersions, previousSnapshot, nextSnapshot } = options;
  return PARTS.reduce<Record<Part, number>>(
    (nextVersions, part) => {
      const changed = _didPartChange({ previousSnapshot, nextSnapshot, part });
      return {
        ...nextVersions,
        [part]: changed ? previousVersions[part] + 1 : previousVersions[part],
      };
    },
    { ...previousVersions },
  );
}

function _makeSnapshotFromPartsPayload(options: {
  snapshot: HostSnapshot;
  seq: number;
  payload: HostPartsPayload;
}): HostSnapshot {
  const { snapshot, seq, payload } = options;
  const parts: HostParts = {
    session: payload.session,
    database: payload.database,
    query: payload.query,
  };
  if (payload.partErrors && Object.keys(payload.partErrors).length > 0) {
    return {
      seq,
      platform: snapshot.platform,
      parts,
      partErrors: payload.partErrors,
    };
  }
  return { seq, platform: snapshot.platform, parts };
}

function _reconcileDuringGap(options: {
  state: HostReconcilerState;
  event: HostEvent;
}): { state: HostReconcilerState; action: HostSequenceAction } {
  const { state, event } = options;
  if (event.seq <= state.lastSeq) {
    return { state, action: "ignore" };
  }
  const targetSeq = Math.max(state.resnapshotTargetSeq ?? event.seq, event.seq);
  return {
    state: { ...state, resnapshotTargetSeq: targetSeq },
    action: "resnapshot",
  };
}

function _applyInOrderEvent(options: {
  state: HostReconcilerState;
  event: HostEvent;
}): HostReconcilerState {
  const { state, event } = options;
  const updatedSnapshot: HostSnapshot =
    event.kind === "parts"
      ? _makeSnapshotFromPartsPayload({
          snapshot: state.snapshot,
          seq: event.seq,
          payload: event.payload,
        })
      : { ...state.snapshot, seq: event.seq };
  const partVersions =
    event.kind === "parts"
      ? _advancePartVersions({
          previousVersions: state.partVersions,
          previousSnapshot: state.snapshot,
          nextSnapshot: updatedSnapshot,
        })
      : state.partVersions;
  return {
    snapshot: updatedSnapshot,
    lastSeq: event.seq,
    resnapshotTargetSeq: undefined,
    partVersions,
  };
}

function _getNextPartRetryState(options: {
  existingState?: PartRetryUiState;
  nextSnapshot: HostSnapshot;
  part: Part;
  isConfirmableAttempt: boolean;
}): PartRetryUiState | undefined {
  const { existingState, nextSnapshot, part, isConfirmableAttempt } = options;
  if (nextSnapshot.parts[part] !== "failed" || !isConfirmableAttempt) {
    return existingState;
  }
  const snapshotRetryable = nextSnapshot.partErrors?.[part]?.retryable === true;
  const confirmedNonRetryable =
    existingState?.retryable === false &&
    existingState.isStatusUnconfirmed !== true;
  return {
    retryable: confirmedNonRetryable ? false : snapshotRetryable,
    hasFailedAttempt: true,
  };
}

function _makeFromSnapshot(snapshot: HostSnapshot): HostReconcilerState {
  return {
    snapshot,
    lastSeq: snapshot.seq,
    resnapshotTargetSeq: undefined,
    partVersions: { session: 0, database: 0, query: 0 },
  };
}

function _getChangedParts(options: {
  previousSnapshot: HostSnapshot;
  nextSnapshot: HostSnapshot;
}): Part[] {
  const { previousSnapshot, nextSnapshot } = options;
  return PARTS.filter((part) => {
    return _didPartChange({ previousSnapshot, nextSnapshot, part });
  });
}

function _reconcileEvent(options: {
  state: HostReconcilerState;
  event: HostEvent;
}): { state: HostReconcilerState; action: HostSequenceAction } {
  const { state, event } = options;
  if (state.resnapshotTargetSeq !== undefined) {
    return _reconcileDuringGap({ state, event });
  }
  const action = HostContracts.getSequenceAction({
    lastSeq: state.lastSeq,
    incomingSeq: event.seq,
  });
  return match(action)
    .with("ignore", () => {
      return { state, action: "ignore" as const };
    })
    .with("resnapshot", () => {
      return {
        state: { ...state, resnapshotTargetSeq: event.seq },
        action: "resnapshot" as const,
      };
    })
    .with("apply", () => {
      return {
        state: _applyInOrderEvent({ state, event }),
        action: "apply" as const,
      };
    })
    .exhaustive();
}

function _applySnapshot(options: {
  state: HostReconcilerState;
  snapshot: HostSnapshot;
}): {
  state: HostReconcilerState;
  applied: boolean;
  needsResnapshot: boolean;
} {
  const { state, snapshot } = options;
  if (snapshot.seq < state.lastSeq) {
    return {
      state,
      applied: false,
      needsResnapshot: state.resnapshotTargetSeq !== undefined,
    };
  }
  const clearsGap =
    state.resnapshotTargetSeq !== undefined &&
    snapshot.seq >= state.resnapshotTargetSeq;
  const remainingTargetSeq = clearsGap ? undefined : state.resnapshotTargetSeq;
  const partVersions = _advancePartVersions({
    previousVersions: state.partVersions,
    previousSnapshot: state.snapshot,
    nextSnapshot: snapshot,
  });
  return {
    state: {
      snapshot,
      lastSeq: snapshot.seq,
      resnapshotTargetSeq: remainingTargetSeq,
      partVersions,
    },
    applied: true,
    needsResnapshot: remainingTargetSeq !== undefined,
  };
}

function _isPartRetryable(
  options: Readonly<{
    snapshot: HostSnapshot;
    part: Part;
    retryState?: PartRetryUiState;
  }>,
): boolean {
  const { snapshot, part, retryState } = options;
  return (
    snapshot.parts[part] === "failed" &&
    snapshot.partErrors?.[part]?.retryable === true &&
    retryState?.isStatusUnconfirmed !== true &&
    retryState?.retryable !== false
  );
}

function _reconcilePartRetryStates(options: {
  partRetryStates: Partial<Record<Part, PartRetryUiState>>;
  previousSnapshot: HostSnapshot;
  nextSnapshot: HostSnapshot;
}): Partial<Record<Part, PartRetryUiState>> {
  const { partRetryStates, previousSnapshot, nextSnapshot } = options;
  return PARTS.reduce<Partial<Record<Part, PartRetryUiState>>>(
    (retained, part) => {
      const state = partRetryStates[part];
      if (
        nextSnapshot.parts[part] === "starting" &&
        state?.isStatusUnconfirmed
      ) {
        return { ...retained, [part]: state };
      }
      if (!state || nextSnapshot.parts[part] !== "failed") {
        return retained;
      }
      const changed = _didPartChange({ previousSnapshot, nextSnapshot, part });
      return changed ? retained : { ...retained, [part]: state };
    },
    {},
  );
}

function _reconcileRetryAttempts(options: {
  attemptedRetryParts: ReadonlySet<Part>;
  partRetryStates: Partial<Record<Part, PartRetryUiState>>;
  nextSnapshot: HostSnapshot;
  confirmableParts: ReadonlySet<Part>;
}): {
  partRetryStates: Partial<Record<Part, PartRetryUiState>>;
  attemptedRetryParts: Set<Part>;
} {
  const {
    attemptedRetryParts,
    partRetryStates,
    nextSnapshot,
    confirmableParts,
  } = options;
  const nextAttemptedRetryParts = new Set<Part>(attemptedRetryParts);
  const nextPartRetryStates = PARTS.reduce<
    Partial<Record<Part, PartRetryUiState>>
  >((nextStates, part) => {
    const partState = nextSnapshot.parts[part];
    if (partState === "ready" || partState === "inactive") {
      nextAttemptedRetryParts.delete(part);
      return nextStates;
    }
    const nextState = _getNextPartRetryState({
      existingState: partRetryStates[part],
      nextSnapshot,
      part,
      isConfirmableAttempt:
        confirmableParts.has(part) && attemptedRetryParts.has(part),
    });
    return nextState ? { ...nextStates, [part]: nextState } : nextStates;
  }, {});
  return {
    partRetryStates: nextPartRetryStates,
    attemptedRetryParts: nextAttemptedRetryParts,
  };
}

/**
 * Pure sequence reconciliation and per-part retry state transitions for the
 * desktop host event stream during startup and recovery.
 */
export const HostEventReconciler = {
  /**
   * Anchors host event reconciliation at an already-validated initial snapshot.
   * Used by `startDesktop` right after the initial `host_snapshot` succeeds.
   */
  makeFromSnapshot: _makeFromSnapshot,
  /**
   * Returns every desktop part whose status or typed error changed between
   * `previousSnapshot` and `nextSnapshot`.
   */
  getChangedParts: _getChangedParts,
  /**
   * Evaluates an incoming `HostEvent` against the current sequence state,
   * holding gapped events until a fresh snapshot reaches `resnapshotTargetSeq`.
   */
  reconcileEvent: _reconcileEvent,
  /**
   * Applies a validated `HostSnapshot`, never rolling state backward when an
   * older snapshot arrives and clearing resnapshot only at or past the gap seq.
   */
  applySnapshot: _applySnapshot,
  /**
   * Returns `true` only when `part` is failed and carries a typed `HostError`
   * with `retryable: true` not superseded by a non-retryable retry response or
   * an unconfirmed retry status.
   */
  isPartRetryable: _isPartRetryable,
  /**
   * Reconciles per-part retry UI states across snapshot transitions, clearing
   * failure copy when its state or error changes. Unconfirmed Starting
   * status remains until an explicit status check or event confirms a result.
   */
  reconcilePartRetryStates: _reconcilePartRetryStates,
  /**
   * Reconciles per-part retry attempts after `parts` events or snapshots,
   * returning updated retry states and the remaining attempted parts set.
   */
  reconcileRetryAttempts: _reconcileRetryAttempts,
} as const;
