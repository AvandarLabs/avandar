/**
 * Bounded, redacted internal diagnostic store for desktop startup and recovery
 * failures. Keeps allowlisted codes out of user alerts while preserving them
 * for diagnostics tooling and behavioral tests.
 */

import { getDefaultDiagnosticCodeFromPart } from "./desktopErrorClassification";
import type {
  HostSnapshot,
  Part,
} from "$/platform/ipc/contracts/HostContracts";
import type { DesktopDiagnosticCode } from "./desktopErrorClassification";

/** Static scope identifying where a redacted desktop diagnostic arose. */
export type DesktopDiagnosticScope =
  | "handshake"
  | "part"
  | "retry"
  | "close"
  | "menu";

/** Bounded internal diagnostic record containing only allowlisted metadata. */
export type DesktopDiagnosticEntry = {
  scope: DesktopDiagnosticScope;
  code: DesktopDiagnosticCode;
  retryable: boolean;
  part?: Part;
};

/** Latest handshake failure summary stored internally without UI display. */
export type DesktopHandshakeDiagnostic = {
  code: DesktopDiagnosticCode;
  retryable: boolean;
};

/** Snapshot of redacted internal desktop diagnostics kept out of visible UI. */
export type DesktopDiagnosticsSnapshot = {
  handshake?: DesktopHandshakeDiagnostic;
  parts: Partial<Record<Part, DesktopDiagnosticCode>>;
  entries: DesktopDiagnosticEntry[];
};

type DesktopPartDiagnosticState = {
  code: DesktopDiagnosticCode;
  retryable: boolean;
};

const ALL_PARTS: readonly Part[] = ["session", "database", "query"];
const MAX_DESKTOP_DIAGNOSTIC_ENTRIES = 128;

let _handshake: DesktopHandshakeDiagnostic | undefined;
let _snapshotPartStates: Partial<Record<Part, DesktopPartDiagnosticState>> = {};
let _partCodes: Partial<Record<Part, DesktopDiagnosticCode>> = {};
const _entries: DesktopDiagnosticEntry[] = [];

function _pushEntry(entry: Readonly<DesktopDiagnosticEntry>): void {
  if (_entries.length >= MAX_DESKTOP_DIAGNOSTIC_ENTRIES) {
    _entries.shift();
  }
  _entries.push({ ...entry });
}

function _isSamePartDiagnostic(options: {
  previous?: DesktopPartDiagnosticState;
  nextState: DesktopPartDiagnosticState;
}): boolean {
  const { previous, nextState } = options;
  return (
    previous !== undefined &&
    previous.code === nextState.code &&
    previous.retryable === nextState.retryable
  );
}

/** Records a redacted handshake failure for internal desktop diagnostics. */
export function recordDesktopHandshakeDiagnostic(
  options: Readonly<DesktopHandshakeDiagnostic>,
): void {
  _handshake = { code: options.code, retryable: options.retryable };
  _pushEntry({
    scope: "handshake",
    code: options.code,
    retryable: options.retryable,
  });
}

/** Clears the active handshake failure once a desktop handshake succeeds. */
export function clearDesktopHandshakeDiagnostic(): void {
  _handshake = undefined;
}

/**
 * Syncs per-part diagnostics from a validated `HostSnapshot`, recording code
 * or retryability changes while preserving retry codes on unchanged parts.
 */
export function syncDesktopPartDiagnosticsFromSnapshot(
  snapshot: Readonly<HostSnapshot>,
): void {
  const nextSnapshotStates: Partial<Record<Part, DesktopPartDiagnosticState>> =
    {};
  const nextPartCodes: Partial<Record<Part, DesktopDiagnosticCode>> = {};
  ALL_PARTS.forEach((part) => {
    if (snapshot.parts[part] !== "failed") {
      return;
    }
    const partError = snapshot.partErrors?.[part];
    const nextState: DesktopPartDiagnosticState = {
      code: partError?.code ?? getDefaultDiagnosticCodeFromPart(part),
      retryable: partError?.retryable === true,
    };
    const previousState = _snapshotPartStates[part];
    nextSnapshotStates[part] = nextState;
    if (_isSamePartDiagnostic({ previous: previousState, nextState })) {
      nextPartCodes[part] = _partCodes[part] ?? nextState.code;
      return;
    }
    nextPartCodes[part] = nextState.code;
    _pushEntry({
      scope: "part",
      part,
      code: nextState.code,
      retryable: nextState.retryable,
    });
  });
  _snapshotPartStates = nextSnapshotStates;
  _partCodes = nextPartCodes;
}

/** Records a redacted failure returned when retrying a failed subsystem. */
export function recordDesktopPartRetryDiagnostic(
  options: Readonly<{
    part: Part;
    code: DesktopDiagnosticCode;
    retryable: boolean;
  }>,
): void {
  _partCodes = { ..._partCodes, [options.part]: options.code };
  _pushEntry({
    scope: "retry",
    part: options.part,
    code: options.code,
    retryable: options.retryable,
  });
}

/** Records a redacted failure code returned when replying to a close prompt. */
export function recordDesktopCloseDiagnostic(
  options: Readonly<{ code: DesktopDiagnosticCode; retryable: boolean }>,
): void {
  _pushEntry({
    scope: "close",
    code: options.code,
    retryable: options.retryable,
  });
}

/** Records a redacted failure code returned when syncing native menu labels. */
export function recordDesktopMenuDiagnostic(
  options: Readonly<{ code: DesktopDiagnosticCode; retryable: boolean }>,
): void {
  _pushEntry({
    scope: "menu",
    code: options.code,
    retryable: options.retryable,
  });
}

/** Returns a defensive copy of internal desktop diagnostic state. */
export function getDesktopDiagnostics(): DesktopDiagnosticsSnapshot {
  return {
    handshake: _handshake ? { ..._handshake } : undefined,
    parts: { ..._partCodes },
    entries: _entries.map((entry) => {
      return { ...entry };
    }),
  };
}

/** Clears all retained internal desktop diagnostics during teardown. */
export function resetDesktopDiagnostics(): void {
  _handshake = undefined;
  _snapshotPartStates = {};
  _partCodes = {};
  _entries.length = 0;
}
