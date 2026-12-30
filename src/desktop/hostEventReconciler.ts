/**
 * Host event sequence reconciliation and per-part retryability state helpers
 * for desktop startup and recovery.
 */

import { HostContracts } from "$/platform/ipc/contracts/HostContracts";
import type {
  HostError,
  HostEvent,
  HostParts,
  HostPartsPayload,
  HostSequenceAction,
  HostSnapshot,
  Part,
} from "$/platform/ipc/contracts/HostContracts";
import type { PartRetryUiState } from "./desktopErrorClassification";

/** Sequence reconciliation state for the renderer host event subscriber. */
export type HostReconcilerState = {
  snapshot: HostSnapshot;
  lastSeq: number;
  resnapshotTargetSeq: number | null;
  partVersions: Record<Part, number>;
};

const ALL_PARTS: readonly Part[] = ["session", "database", "query"];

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
  return ALL_PARTS.reduce<Record<Part, number>>(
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
    resnapshotTargetSeq: null,
    partVersions,
  };
}

/**
 * Anchors host event reconciliation at an already-validated initial snapshot.
 * Used by `startDesktop` right after the initial `host_snapshot` succeeds.
 */
export function makeReconcilerFromSnapshot(
  snapshot: HostSnapshot,
): HostReconcilerState {
  return {
    snapshot,
    lastSeq: snapshot.seq,
    resnapshotTargetSeq: null,
    partVersions: { session: 0, database: 0, query: 0 },
  };
}

/**
 * Returns every desktop part whose status or typed error changed between
 * `previousSnapshot` and `nextSnapshot`. Use it when attributing a snapshot or
 * `parts` transition to individual subsystems, such as retry reconciliation.
 */
export function getChangedParts(options: {
  previousSnapshot: HostSnapshot;
  nextSnapshot: HostSnapshot;
}): Part[] {
  const { previousSnapshot, nextSnapshot } = options;
  return ALL_PARTS.filter((part) => {
    return _didPartChange({ previousSnapshot, nextSnapshot, part });
  });
}

/**
 * Evaluates an incoming `HostEvent` against the current sequence state, holding
 * gapped events until a fresh snapshot reaches `resnapshotTargetSeq`.
 */
export function reconcileHostEvent(options: {
  state: HostReconcilerState;
  event: HostEvent;
}): { state: HostReconcilerState; action: HostSequenceAction } {
  const { state, event } = options;
  if (state.resnapshotTargetSeq !== null) {
    return _reconcileDuringGap({ state, event });
  }
  const action = HostContracts.getSequenceAction({
    lastSeq: state.lastSeq,
    incomingSeq: event.seq,
  });
  if (action === "ignore") {
    return { state, action };
  }
  if (action === "resnapshot") {
    return { state: { ...state, resnapshotTargetSeq: event.seq }, action };
  }
  return { state: _applyInOrderEvent({ state, event }), action: "apply" };
}

/**
 * Applies a validated `HostSnapshot`, never rolling state backward when an
 * older snapshot arrives and clearing resnapshot only at or past the gap seq.
 */
export function applyHostSnapshot(options: {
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
      needsResnapshot: state.resnapshotTargetSeq !== null,
    };
  }
  const clearsGap =
    state.resnapshotTargetSeq !== null &&
    snapshot.seq >= state.resnapshotTargetSeq;
  const remainingTargetSeq = clearsGap ? null : state.resnapshotTargetSeq;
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
    needsResnapshot: remainingTargetSeq !== null,
  };
}

/**
 * Returns `true` only when `part` is failed and carries a typed `HostError`
 * with `retryable: true` not superseded by a non-retryable retry response or
 * an unconfirmed retry status. A bare `"failed"` state never implies retry is
 * safe.
 */
export function isPartRetryable(
  options: Readonly<{
    snapshot: HostSnapshot;
    part: Part;
    retryState?: PartRetryUiState;
  }>,
): boolean {
  const { snapshot, part, retryState } = options;
  if (snapshot.parts[part] !== "failed") {
    return false;
  }
  if (snapshot.partErrors?.[part]?.retryable !== true) {
    return false;
  }
  if (retryState?.isStatusUnconfirmed === true) {
    return false;
  }
  return retryState?.retryable !== false;
}

/**
 * Reconciles per-part retry UI states across snapshot transitions, clearing a
 * part only when it leaves `"failed"` or its typed error entry changes.
 */
export function reconcilePartRetryStates(options: {
  partRetryStates: Partial<Record<Part, PartRetryUiState>>;
  previousSnapshot: HostSnapshot;
  nextSnapshot: HostSnapshot;
}): Partial<Record<Part, PartRetryUiState>> {
  const { partRetryStates, previousSnapshot, nextSnapshot } = options;
  return ALL_PARTS.reduce<Partial<Record<Part, PartRetryUiState>>>(
    (retained, part) => {
      const state = partRetryStates[part];
      if (!state || nextSnapshot.parts[part] !== "failed") {
        return retained;
      }
      const changed = _didPartChange({ previousSnapshot, nextSnapshot, part });
      return changed ? retained : { ...retained, [part]: state };
    },
    {},
  );
}

function _getConfirmedPartRetryState(options: {
  existingState?: PartRetryUiState;
  nextSnapshot: HostSnapshot;
  part: Part;
}): PartRetryUiState {
  const { existingState, nextSnapshot, part } = options;
  const snapshotRetryable = nextSnapshot.partErrors?.[part]?.retryable === true;
  const confirmedNonRetryable =
    existingState?.retryable === false &&
    existingState.isStatusUnconfirmed !== true;
  return {
    retryable: confirmedNonRetryable ? false : snapshotRetryable,
    hasFailedAttempt: true,
  };
}

/**
 * Reconciles per-part retry attempts after `parts` events or snapshots. Clears
 * attempts once a part leaves `"failed"` for `"ready"` or `"inactive"`,
 * retains them through `"starting"`, confirms failed parts in
 * `confirmableParts`, and preserves existing state for unconfirmed parts.
 */
export function reconcileRetryAttempts(options: {
  attemptedRetryParts: Set<Part>;
  partRetryStates: Partial<Record<Part, PartRetryUiState>>;
  nextSnapshot: HostSnapshot;
  confirmableParts: ReadonlySet<Part>;
}): Partial<Record<Part, PartRetryUiState>> {
  const {
    attemptedRetryParts,
    partRetryStates,
    nextSnapshot,
    confirmableParts,
  } = options;
  return ALL_PARTS.reduce<Partial<Record<Part, PartRetryUiState>>>(
    (nextStates, part) => {
      const partState = nextSnapshot.parts[part];
      if (partState === "ready" || partState === "inactive") {
        attemptedRetryParts.delete(part);
        return nextStates;
      }
      const existingState = partRetryStates[part];
      if (
        partState === "failed" &&
        confirmableParts.has(part) &&
        attemptedRetryParts.has(part)
      ) {
        return {
          ...nextStates,
          [part]: _getConfirmedPartRetryState({
            existingState,
            nextSnapshot,
            part,
          }),
        };
      }
      return existingState
        ? { ...nextStates, [part]: existingState }
        : nextStates;
    },
    {},
  );
}
