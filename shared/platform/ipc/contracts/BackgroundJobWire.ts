import { z } from "zod";
import { BackgroundJobRowHelpers } from "$/platform/ipc/contracts/BackgroundJobRowHelpers.ts";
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

const UUID_SCHEMA = z.uuid();

function _invalidReply(): JobReply {
  return { kind: "failure", reason: "invalid", status: 0, data: null };
}

function _isValidUuid(value: unknown): value is string {
  return typeof value === "string" && UUID_SCHEMA.safeParse(value).success;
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
    !_isValidUuid(raw.userId) ||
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
    return _isValidUuid(raw.jobId)
      ? { kind: "byId", jobId: raw.jobId }
      : undefined;
  }
  if (raw.kind === "cancel" && hasKeys(["kind", "jobId"])) {
    return _isValidUuid(raw.jobId)
      ? { kind: "cancel", jobId: raw.jobId }
      : undefined;
  }
  if (raw.kind === "unfinished" && hasKeys(["kind"])) {
    return { kind: "unfinished" };
  }
  if (raw.kind === "wake" && hasKeys(["kind"])) {
    return { kind: "wake" };
  }
  return undefined;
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
  const isHttpError =
    Number.isInteger(status) && status >= 400 && status <= 599;
  const isAnyHttp = Number.isInteger(status) && status >= 100 && status <= 599;
  if (reason === "http") {
    return isHttpError;
  }
  if (reason === "cancel_not_allowed") {
    return (
      Number.isInteger(status) &&
      status >= 400 &&
      status <= 499 &&
      status !== 401
    );
  }
  if (reason === "network" || reason === "stale") {
    return status === 0;
  }
  if (reason === "session") {
    return status === 0 || status === 401;
  }
  return status === 0 || isAnyHttp;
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
  const validReason =
    reason === "http" ||
    reason === "network" ||
    reason === "session" ||
    reason === "stale" ||
    reason === "cancel_not_allowed" ||
    reason === "invalid";
  if (!validReason || !_isValidFailureStatus({ reason, status: raw.status })) {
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
  return allValid ? { kind: "rows", rows: parsedRows } : _invalidReply();
}

function _parseJobReply(raw: unknown): JobReply {
  if (!_isTaggedRecord(raw)) {
    return _invalidReply();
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
  return raw.kind === "failure"
    ? (_parseFailureReply(raw) ?? _invalidReply())
    : _invalidReply();
}

/**
 * Runtime request and reply validators shared by desktop background-job IPC
 * contracts, `BackgroundJobHandlers`, and `JobHttp`.
 */
export const BackgroundJobWire = {
  /** Returns whether `value` is a syntactically valid RFC UUID string. */
  isValidUuid: _isValidUuid,

  /** Validates a strict {@link JobOp} without allowing extra keys. */
  parseJobOp: _parseJobOp,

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
