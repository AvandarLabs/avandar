import { HostContracts } from "$/platform/ipc/contracts/HostContracts";
import type {
  HostErrorCode,
  HostEvent,
  HostSequenceAction,
  HostSnapshot,
  Part,
} from "$/platform/ipc/contracts/HostContracts";

/** Safe static diagnostic codes displayed in desktop recovery alerts. */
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
    if (event.seq <= state.lastSeq) {
      return { state, action: "ignore" };
    }
    const targetSeq = Math.max(state.resnapshotTargetSeq, event.seq);
    return {
      state: { ...state, resnapshotTargetSeq: targetSeq },
      action: "resnapshot",
    };
  }

  const action = HostContracts.getSequenceAction({
    lastSeq: state.lastSeq,
    incomingSeq: event.seq,
  });
  if (action === "ignore") {
    return { state, action };
  }
  if (action === "resnapshot") {
    return {
      state: { ...state, resnapshotTargetSeq: event.seq },
      action,
    };
  }

  const updatedSnapshot: HostSnapshot =
    event.kind === "parts"
      ? { ...state.snapshot, seq: event.seq, parts: event.payload }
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

/** Returns the default safe diagnostic code for a failed desktop part. */
export function getDefaultDiagnosticCodeFromPart(
  part: Part,
): DesktopDiagnosticCode {
  return DEFAULT_PART_DIAGNOSTIC_CODES[part];
}

/**
 * Keeps per-part retry error codes only for subsystems still in the failed
 * state after a newer snapshot or `parts` event arrives.
 */
export function getRetainedPartErrorCodesFromSnapshot(options: {
  partErrorCodes: Partial<Record<Part, DesktopDiagnosticCode>>;
  snapshot: HostSnapshot;
}): Partial<Record<Part, DesktopDiagnosticCode>> {
  const { partErrorCodes, snapshot } = options;
  return ALL_PARTS.reduce<Partial<Record<Part, DesktopDiagnosticCode>>>(
    (retained, part) => {
      const code = partErrorCodes[part];
      if (code && snapshot.parts[part] === "failed") {
        return { ...retained, [part]: code };
      }
      return retained;
    },
    {},
  );
}

/** Returns a copy of `partErrorCodes` without an entry for `part`. */
export function getPartErrorCodesWithoutPart(options: {
  partErrorCodes: Partial<Record<Part, DesktopDiagnosticCode>>;
  part: Part;
}): Partial<Record<Part, DesktopDiagnosticCode>> {
  const { partErrorCodes, part: clearedPart } = options;
  return ALL_PARTS.reduce<Partial<Record<Part, DesktopDiagnosticCode>>>(
    (retained, part) => {
      const code = partErrorCodes[part];
      if (code && part !== clearedPart) {
        return { ...retained, [part]: code };
      }
      return retained;
    },
    {},
  );
}

/**
 * Extracts a safe allowlisted diagnostic code from an unknown host failure so
 * raw error messages and sensitive tokens never reach the desktop UI.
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
 * Classifies a desktop handshake failure into a safe diagnostic code:
 * structured `HostError` codes first, `"invalid_snapshot"` only for snapshot
 * contract validation failures, and `"host_unavailable"` for all other errors.
 */
export function getHandshakeDiagnosticCodeFromError(
  error: unknown,
): DesktopDiagnosticCode {
  if (error instanceof InvalidHostSnapshotError) {
    return "invalid_snapshot";
  }
  return getSafeDiagnosticCodeFromError({
    error,
    fallback: "host_unavailable",
  });
}
