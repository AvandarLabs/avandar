/**
 * Typed desktop error classification and sentinel errors separating schema
 * validation failures from host IPC errors and unknown transport failures.
 */

import { HostContracts } from "$/platform/ipc/contracts/HostContracts";
import type {
  HostErrorCode,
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

/** High-level cause selecting localized handshake recovery copy. */
export type DesktopHandshakeFailureReason =
  | "unavailable"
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

/** Classified part, close, or menu failure carrying a code and flag. */
export type PartRetryFailure = {
  code: DesktopDiagnosticCode;
  retryable: boolean;
  isFailed?: boolean;
};

/** UI-safe retry outcome flags for a failed subsystem (contains no codes). */
export type PartRetryUiState = {
  retryable: boolean;
  hasFailedAttempt: boolean;
  isStatusUnconfirmed?: boolean;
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

const DEFAULT_PART_DIAGNOSTIC_CODES: Record<Part, DesktopDiagnosticCode> = {
  session: "desktop_session_failed",
  database: "desktop_database_failed",
  query: "desktop_query_failed",
};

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

/** Returns the default safe diagnostic code for a failed desktop part. */
export function getDefaultDiagnosticCodeFromPart(
  part: Part,
): DesktopDiagnosticCode {
  return DEFAULT_PART_DIAGNOSTIC_CODES[part];
}

/**
 * Classifies a `host_retry` rejection into an allowlisted internal code and
 * retryability flag, honoring typed `HostError.retryable` when present.
 */
export function getPartRetryFailureFromError(error: unknown): PartRetryFailure {
  try {
    const parsed = HostContracts.parseError(error);
    const isFailed =
      parsed.code === "part_not_retryable" &&
      typeof parsed.details.is_failed === "boolean"
        ? parsed.details.is_failed
        : undefined;
    return isFailed === undefined
      ? { code: parsed.code, retryable: parsed.retryable }
      : { code: parsed.code, retryable: parsed.retryable, isFailed };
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
 * Classifies a `host_set_menu` rejection into an allowlisted internal code and
 * retryability flag, defaulting unknown errors to `host_unavailable`.
 */
export function getMenuSyncFailureFromError(error: unknown): PartRetryFailure {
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
      reason: "unavailable",
    };
  }
}
