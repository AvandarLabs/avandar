import { matchLiteral } from "@avandar/utils";
import { HostContracts } from "$/platform/ipc/contracts/HostContracts";
import { InvalidHostSnapshotError } from "./InvalidHostSnapshotError";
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

/** Classified part, close, menu, or session failure with its code and flag. */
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
  return matchLiteral(options.code, {
    unauthorized_origin: "unauthorized",
    unauthorized_webview: "unauthorized",
    subframe_denied: "unauthorized",
    unknown_operation: "manual",
    invalid_payload: "manual",
    payload_too_large: "manual",
    part_not_retryable: "manual",
    close_reply_unknown: "manual",
    profile_in_use: "manual",
    storage_unavailable: "manual",
    insufficient_space: "manual",
    profile_lease_lost: "manual",
    credential_store_locked: "manual",
    credential_access_denied: "manual",
    session_not_configured: "manual",
    internal_error: "manual",
  } as const);
}

function _getDefaultDiagnosticCodeFromPart(part: Part): DesktopDiagnosticCode {
  return DEFAULT_PART_DIAGNOSTIC_CODES[part];
}

function _getPartRetryFailureFromError(error: unknown): PartRetryFailure {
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

function _getCloseReplyFailureFromError(error: unknown): PartRetryFailure {
  try {
    const parsed = HostContracts.parseError(error);
    return { code: parsed.code, retryable: parsed.retryable };
  } catch {
    return { code: "host_unavailable", retryable: true };
  }
}

function _getMenuSyncFailureFromError(error: unknown): PartRetryFailure {
  try {
    const parsed = HostContracts.parseError(error);
    return { code: parsed.code, retryable: parsed.retryable };
  } catch {
    return { code: "host_unavailable", retryable: true };
  }
}

function _getSessionFailureFromError(error: unknown): PartRetryFailure {
  if (error instanceof InvalidHostSnapshotError) {
    return { code: "invalid_snapshot", retryable: false };
  }
  try {
    const parsed = HostContracts.parseError(error);
    return { code: parsed.code, retryable: parsed.retryable };
  } catch {
    return { code: "host_unavailable", retryable: true };
  }
}

function _getHandshakeFailureFromError(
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

/**
 * Classifiers that map desktop IPC and schema errors into allowlisted internal
 * diagnostic codes, retryability flags, and user-safe recovery reasons.
 *
 * Separates schema validation failures from host IPC errors and unknown
 * transport failures.
 */
export const DesktopErrorClassification = {
  /** Returns the default safe diagnostic code for a failed desktop part. */
  getDefaultDiagnosticCodeFromPart: _getDefaultDiagnosticCodeFromPart,
  /**
   * Classifies a `host_retry` rejection into an allowlisted internal code and
   * retryability flag, honoring typed `HostError.retryable` when present.
   */
  getPartRetryFailureFromError: _getPartRetryFailureFromError,
  /**
   * Classifies a `host_close_reply` rejection into an allowlisted internal code
   * and retryability flag, defaulting unknown errors to `host_unavailable`.
   */
  getCloseReplyFailureFromError: _getCloseReplyFailureFromError,
  /**
   * Classifies a `host_set_menu` rejection into an allowlisted internal code
   * and retryability flag, defaulting unknown errors to `host_unavailable`.
   */
  getMenuSyncFailureFromError: _getMenuSyncFailureFromError,
  /**
   * Classifies a rejected session read, sign-out or browser sign-in request
   * into an allowlisted internal code and retryability flag, defaulting unknown
   * errors to `host_unavailable`.
   */
  getSessionFailureFromError: _getSessionFailureFromError,
  /**
   * Classifies a desktop handshake failure into an allowlisted internal code,
   * retryability flag, and high-level reason for localized recovery copy.
   */
  getHandshakeFailureFromError: _getHandshakeFailureFromError,
} as const;
