import { match } from "ts-pattern";
import { BackgroundJobFailureReplies } from "$/platform/ipc/contracts/BackgroundJobFailureReplies.ts";
import { BackgroundJobRowHelpers } from "$/platform/ipc/contracts/BackgroundJobRowHelpers.ts";
import { BackgroundJobStartHelpers } from "$/platform/ipc/contracts/BackgroundJobStartHelpers.ts";
import type { BackgroundJob } from "$/models/jobs/BackgroundJob/BackgroundJob.ts";
import type {
  BackgroundJobExecuteRequest,
  BackgroundJobSessionRequest,
  DesktopSession,
  JobFailureReason,
  JobOp,
  JobReply,
  Owner,
} from "$/platform/ipc/contracts/BackgroundJobContracts.ts";

/**
 * Sanitized failure reasons a background job reply may carry, in the order
 * {@link JobFailureReason} documents them.
 */
export const JOB_FAILURE_REASONS = [
  "http",
  "network",
  "session",
  "session_refreshed",
  "stale",
  "cancel_not_allowed",
  "invalid",
] as const;

const JOB_FAILURE_REASON_SET = new Set<unknown>(JOB_FAILURE_REASONS);

const CAN_RESEND_AFTER_REJECTION: Record<JobOp["kind"], boolean> = {
  byId: true,
  unfinished: true,
  cancel: true,
  wake: true,
  // Accepting a start can spend paid lookups, so only a person's new press
  // may send another one.
  startGeocodeDataset: false,
};

function _isFailureReason(value: unknown): value is JobFailureReason {
  return JOB_FAILURE_REASON_SET.has(value);
}

function _isTaggedRecord(
  value: unknown,
): value is Record<string, unknown> & { kind: string } {
  return (
    BackgroundJobRowHelpers.isPlainRecord(value) &&
    typeof value.kind === "string"
  );
}

function _parseOwner(raw: unknown): Owner | undefined {
  if (
    !BackgroundJobRowHelpers.isPlainRecord(raw) ||
    !BackgroundJobRowHelpers.hasExactKeys({
      record: raw,
      keys: ["userId", "generation"],
    })
  ) {
    return undefined;
  }
  if (
    !BackgroundJobRowHelpers.isValidUuid(raw.userId) ||
    !BackgroundJobRowHelpers.isNonNegativeSafeInt(raw.generation)
  ) {
    return undefined;
  }
  return {
    userId: raw.userId,
    generation: raw.generation === 0 ? 0 : raw.generation,
  };
}

function _parseJobOp(raw: unknown): JobOp | undefined {
  if (!_isTaggedRecord(raw)) {
    return undefined;
  }
  const hasKeys = (keys: readonly string[]) => {
    return BackgroundJobRowHelpers.hasExactKeys({ record: raw, keys });
  };
  if (raw.kind === "byId" && hasKeys(["kind", "jobId"])) {
    return BackgroundJobRowHelpers.isValidUuid(raw.jobId)
      ? { kind: "byId", jobId: raw.jobId }
      : undefined;
  }
  if (raw.kind === "cancel" && hasKeys(["kind", "jobId"])) {
    return BackgroundJobRowHelpers.isValidUuid(raw.jobId)
      ? { kind: "cancel", jobId: raw.jobId }
      : undefined;
  }
  if (raw.kind === "unfinished" && hasKeys(["kind"])) {
    return { kind: "unfinished" };
  }
  if (raw.kind === "wake" && hasKeys(["kind"])) {
    return { kind: "wake" };
  }
  return BackgroundJobStartHelpers.parseStartOp(raw);
}

function _parseSessionRequest(
  raw: unknown,
): BackgroundJobSessionRequest | undefined {
  if (!_isTaggedRecord(raw)) {
    return undefined;
  }
  if (
    raw.kind === "inspect" &&
    BackgroundJobRowHelpers.hasExactKeys({ record: raw, keys: ["kind"] })
  ) {
    return { kind: "inspect" };
  }
  if (
    raw.kind === "recover" &&
    BackgroundJobRowHelpers.hasExactKeys({
      record: raw,
      keys: ["kind", "owner"],
    })
  ) {
    const owner = _parseOwner(raw.owner);
    return owner === undefined ? undefined : { kind: "recover", owner };
  }
  return undefined;
}

function _parseExecuteRequest(
  raw: unknown,
): BackgroundJobExecuteRequest | undefined {
  if (
    !BackgroundJobRowHelpers.isPlainRecord(raw) ||
    !BackgroundJobRowHelpers.hasExactKeys({
      record: raw,
      keys: ["owner", "op"],
    })
  ) {
    return undefined;
  }
  const owner = _parseOwner(raw.owner);
  const op = _parseJobOp(raw.op);
  return owner !== undefined && op !== undefined ? { owner, op } : undefined;
}

function _parseDesktopSession(raw: unknown): DesktopSession {
  if (!_isTaggedRecord(raw)) {
    return { kind: "unavailable" };
  }
  const hasKeys = (keys: readonly string[]) => {
    return BackgroundJobRowHelpers.hasExactKeys({ record: raw, keys });
  };
  if (raw.kind === "signedOut" && hasKeys(["kind"])) {
    return { kind: "signedOut" };
  }
  if (raw.kind === "transition" && hasKeys(["kind"])) {
    return { kind: "transition" };
  }
  if (raw.kind === "unavailable" && hasKeys(["kind"])) {
    return { kind: "unavailable" };
  }
  if (
    raw.kind === "session" &&
    hasKeys(["kind", "owner", "mode", "expiresAt"])
  ) {
    const owner = _parseOwner(raw.owner);
    const { mode, expiresAt } = raw;
    const validMode = mode === "online" || mode === "offline-cached";
    const validExpiry =
      typeof expiresAt === "number" && Number.isFinite(expiresAt);
    if (owner !== undefined && validMode && validExpiry) {
      return {
        kind: "session",
        owner,
        mode,
        expiresAt,
      };
    }
  }
  return { kind: "unavailable" };
}

function _isValidFailureStatus(
  options: Readonly<{ reason: JobFailureReason; status: number }>,
): boolean {
  const { reason, status } = options;
  const isInteger = Number.isInteger(status);
  return match(reason)
    .with("http", () => {
      return isInteger && status >= 400 && status <= 599;
    })
    .with("cancel_not_allowed", () => {
      return isInteger && status >= 400 && status <= 499 && status !== 401;
    })
    .with("network", "stale", () => {
      return status === 0;
    })
    .with("session", () => {
      return status === 0 || status === 401;
    })
    .with("session_refreshed", () => {
      return status === 401;
    })
    .with("invalid", () => {
      return status === 0 || (isInteger && status >= 100 && status <= 599);
    })
    .exhaustive();
}

function _parseFailureReply(
  raw: Readonly<Record<string, unknown>>,
): JobReply | undefined {
  if (
    !BackgroundJobRowHelpers.hasExactKeys({
      record: raw,
      keys: ["kind", "reason", "status", "data"],
    }) ||
    raw.data !== null ||
    typeof raw.status !== "number"
  ) {
    return undefined;
  }
  const { reason } = raw;
  if (
    !_isFailureReason(reason) ||
    !_isValidFailureStatus({ reason, status: raw.status })
  ) {
    return undefined;
  }
  return {
    kind: "failure",
    reason,
    status: raw.status === 0 ? 0 : raw.status,
    data: null,
  };
}

function _parseWireRows(rawRows: readonly unknown[]): JobReply {
  const parsedRows: Array<BackgroundJob.T<"DBRead">> = [];
  const allValid = rawRows.every((entry) => {
    const clean = BackgroundJobRowHelpers.parseWireRow(entry);
    if (clean === undefined) {
      return false;
    }
    parsedRows.push(clean);
    return true;
  });
  return allValid
    ? { kind: "rows", rows: parsedRows }
    : BackgroundJobFailureReplies.invalid();
}

function _parseJobReply(raw: unknown): JobReply {
  if (!_isTaggedRecord(raw)) {
    return BackgroundJobFailureReplies.invalid();
  }
  const hasKeys = (keys: readonly string[]) => {
    return BackgroundJobRowHelpers.hasExactKeys({ record: raw, keys });
  };
  if (
    raw.kind === "accepted" &&
    hasKeys(["kind", "status", "data"]) &&
    raw.status === 204 &&
    raw.data === null
  ) {
    return { kind: "accepted", status: 204, data: null };
  }
  if (
    raw.kind === "rpcAccepted" &&
    hasKeys(["kind", "data"]) &&
    raw.data === null
  ) {
    return { kind: "rpcAccepted", data: null };
  }
  if (
    raw.kind === "rows" &&
    hasKeys(["kind", "rows"]) &&
    Array.isArray(raw.rows)
  ) {
    return _parseWireRows(raw.rows);
  }
  if (
    raw.kind === "started" &&
    hasKeys(["kind", "jobId"]) &&
    BackgroundJobRowHelpers.isValidUuid(raw.jobId)
  ) {
    return { kind: "started", jobId: raw.jobId };
  }
  const refusedOrFailed =
    raw.kind === "failure"
      ? _parseFailureReply(raw)
      : BackgroundJobStartHelpers.parseStartRefusedReply(raw);
  return refusedOrFailed ?? BackgroundJobFailureReplies.invalid();
}

/**
 * Runtime request and reply validators for background job traffic. Use them
 * wherever a job request or reply crosses a trust boundary, for example in
 * desktop IPC contracts, main-process handlers, or direct HTTP replies.
 */
export const BackgroundJobWire = {
  /** Returns whether `value` is one of {@link JOB_FAILURE_REASONS}. */
  isFailureReason: _isFailureReason,

  /** Returns whether `value` is a syntactically valid RFC UUID string. */
  isValidUuid: BackgroundJobRowHelpers.isValidUuid,

  /** Validates a strict {@link JobOp} without allowing extra keys. */
  parseJobOp: _parseJobOp,

  /**
   * Returns whether an operation may be sent again automatically after the
   * server rejected its credentials. False for an operation that can spend
   * money.
   */
  canResendAfterRejection: (kind: JobOp["kind"]): boolean => {
    return CAN_RESEND_AFTER_REJECTION[kind];
  },

  /** Validates a strict `backgroundJobs.session` request payload. */
  parseSessionRequest: _parseSessionRequest,

  /** Validates a strict `backgroundJobs.execute` request payload. */
  parseExecuteRequest: _parseExecuteRequest,

  /** Validates a `DesktopSession` reply, failing closed to `unavailable`. */
  parseDesktopSession: _parseDesktopSession,

  /** Validates a `JobReply`, failing closed to `invalid` on forged shapes. */
  parseJobReply: _parseJobReply,

  /**
   * Validates one HTTP DB row and restricts columns, result, and error code.
   */
  sanitizeRow: BackgroundJobRowHelpers.sanitizeRow,
};
