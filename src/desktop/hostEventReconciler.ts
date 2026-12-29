/**
 * Host event sequence reconciliation, typed error classification, and
 * retryability helpers for desktop startup and recovery.
 */

import { HostContracts } from "$/platform/ipc/contracts/HostContracts";
import type {
  HostErrorCode,
  HostEvent,
  HostParts,
  HostPartsPayload,
  HostSequenceAction,
  HostSnapshot,
  Part,
} from "$/platform/ipc/contracts/HostContracts";

/** Safe static diagnostic codes kept internally for desktop diagnostics. */
export type DesktopDiagnosticCode =
  | HostErrorCode
  | "host_unavailable"
  | "invalid_snapshot"
  | "retry_failed"
  | "desktop_session_failed"
  | "desktop_database_failed"
  | "desktop_query_failed";

/** Sequence reconciliation state for the renderer host event subscriber. */
export type HostReconcilerState = {
  snapshot: HostSnapshot;
  lastSeq: number;
  resnapshotTargetSeq: number | null;
};

/** Fallback codes used when an error does not match a structured HostError. */
export type DesktopDiagnosticFallback =
  | "host_unavailable"
  | "invalid_snapshot"
  | "retry_failed";

/** High-level cause selecting localized handshake recovery copy. */
export type DesktopHandshakeFailureReason =
  | "temporary"
  | "invalid_snapshot"
  | "unauthorized"
  | "manual";

/** Classified handshake failure carrying an internal code and retryability. */
export type DesktopHandshakeFailure = {
  code: DesktopDiagnosticCode;
  retryable: boolean;
  reason: DesktopHandshakeFailureReason;
};

/** Classified part retry failure carrying an internal code and retryability. */
export type PartRetryFailure = {
  code: DesktopDiagnosticCode;
  retryable: boolean;
};

/** UI-safe retry outcome flags for a failed subsystem (contains no codes). */
export type PartRetryUiState = {
  retryable: boolean;
  hasFailedAttempt: boolean;
};

/**
 * Sentinel error thrown exclusively when `HostContracts.parseSnapshot` rejects
 * a snapshot payload, distinguishing schema rejection from transport errors.
 */
export class InvalidHostSnapshotError extends Error {
  constructor() {
    super("Invalid host snapshot");
  }
}

const ALL_PARTS: readonly Part[] = ["session", "database", "query"];

const DEFAULT_PART_DIAGNOSTIC_CODES: Record<Part, DesktopDiagnosticCode> = {
  session: "desktop_session_failed",
  database: "desktop_database_failed",
  query: "desktop_query_failed",
};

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

function _getHandshakeReasonFromCode(options: {
  code: HostErrorCode;
  retryable: boolean;
}): DesktopHandshakeFailureReason {
  if (options.retryable) {
    return "temporary";
  }
  if (
    options.code === "unauthorized_origin" ||
    options.code === "unauthorized_webview" ||
    options.code === "subframe_denied"
  ) {
    return "unauthorized";
  }
  return "manual";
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
  };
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
  const updatedSnapshot: HostSnapshot =
    event.kind === "parts"
      ? _makeSnapshotFromPartsPayload({
          snapshot: state.snapshot,
          seq: event.seq,
          payload: event.payload,
        })
      : { ...state.snapshot, seq: event.seq };
  return {
    state: {
      snapshot: updatedSnapshot,
      lastSeq: event.seq,
      resnapshotTargetSeq: null,
    },
    action: "apply",
  };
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

  return {
    state: {
      snapshot,
      lastSeq: snapshot.seq,
      resnapshotTargetSeq: remainingTargetSeq,
    },
    applied: true,
    needsResnapshot: remainingTargetSeq !== null,
  };
}

/**
 * Returns `true` only when `part` is failed and carries a typed `HostError`
 * with `retryable: true` not superseded by a non-retryable retry response.
 * A bare `"failed"` state never implies retry is safe.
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
  return retryState?.retryable !== false;
}

/** Returns the default safe diagnostic code for a failed desktop part. */
export function getDefaultDiagnosticCodeFromPart(
  part: Part,
): DesktopDiagnosticCode {
  return DEFAULT_PART_DIAGNOSTIC_CODES[part];
}

/**
 * Keeps per-part retry outcome flags only for subsystems still in the failed
 * state after a newer snapshot or `parts` event arrives.
 */
export function getRetainedPartRetryStatesFromSnapshot(options: {
  partRetryStates: Partial<Record<Part, PartRetryUiState>>;
  snapshot: HostSnapshot;
}): Partial<Record<Part, PartRetryUiState>> {
  const { partRetryStates, snapshot } = options;
  return ALL_PARTS.reduce<Partial<Record<Part, PartRetryUiState>>>(
    (retained, part) => {
      const state = partRetryStates[part];
      if (state && snapshot.parts[part] === "failed") {
        return { ...retained, [part]: state };
      }
      return retained;
    },
    {},
  );
}

/** Returns a copy of `partRetryStates` without an entry for `part`. */
export function getPartRetryStatesWithoutPart(options: {
  partRetryStates: Partial<Record<Part, PartRetryUiState>>;
  part: Part;
}): Partial<Record<Part, PartRetryUiState>> {
  const { partRetryStates, part: clearedPart } = options;
  return ALL_PARTS.reduce<Partial<Record<Part, PartRetryUiState>>>(
    (retained, part) => {
      const state = partRetryStates[part];
      if (state && part !== clearedPart) {
        return { ...retained, [part]: state };
      }
      return retained;
    },
    {},
  );
}

/**
 * Extracts a safe allowlisted diagnostic code from an unknown host failure so
 * raw error messages and sensitive tokens never reach desktop diagnostics.
 */
export function getSafeDiagnosticCodeFromError(options: {
  error: unknown;
  fallback: DesktopDiagnosticFallback;
}): DesktopDiagnosticCode {
  try {
    return HostContracts.parseError(options.error).code;
  } catch {
    return options.fallback;
  }
}

/**
 * Classifies a `host_retry` rejection into an allowlisted internal code and
 * retryability flag, honoring typed `HostError.retryable` when present.
 */
export function getPartRetryFailureFromError(error: unknown): PartRetryFailure {
  try {
    const parsed = HostContracts.parseError(error);
    return { code: parsed.code, retryable: parsed.retryable };
  } catch {
    return { code: "retry_failed", retryable: true };
  }
}

/**
 * Classifies a `host_close_reply` rejection into an allowlisted internal code
 * and retryability flag, defaulting unknown errors to `host_unavailable`.
 */
export function getCloseReplyFailureFromError(
  error: unknown,
): PartRetryFailure {
  try {
    const parsed = HostContracts.parseError(error);
    return { code: parsed.code, retryable: parsed.retryable };
  } catch {
    return { code: "host_unavailable", retryable: true };
  }
}

/**
 * Classifies a desktop handshake failure into an allowlisted internal code,
 * retryability flag, and high-level reason for localized recovery copy.
 */
export function getHandshakeFailureFromError(
  error: unknown,
): DesktopHandshakeFailure {
  if (error instanceof InvalidHostSnapshotError) {
    return {
      code: "invalid_snapshot",
      retryable: false,
      reason: "invalid_snapshot",
    };
  }
  try {
    const parsed = HostContracts.parseError(error);
    return {
      code: parsed.code,
      retryable: parsed.retryable,
      reason: _getHandshakeReasonFromCode({
        code: parsed.code,
        retryable: parsed.retryable,
      }),
    };
  } catch {
    return {
      code: "host_unavailable",
      retryable: true,
      reason: "temporary",
    };
  }
}

/**
 * Returns only the allowlisted internal diagnostic code for a desktop handshake
 * failure.
 */
export function getHandshakeDiagnosticCodeFromError(
  error: unknown,
): DesktopDiagnosticCode {
  return getHandshakeFailureFromError(error).code;
}
