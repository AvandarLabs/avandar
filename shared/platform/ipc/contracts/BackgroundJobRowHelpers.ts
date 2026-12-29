import { BackgroundJobParsers } from "$/models/jobs/BackgroundJob/BackgroundJob.ts";
import type { BackgroundJob } from "$/models/jobs/BackgroundJob/BackgroundJob.ts";
import type { Json } from "$/types/database.types.ts";

/**
 * Known background job failure codes mapped to user-facing copy. Any other
 * non-null code from the server is normalized to
 * {@link UNKNOWN_BACKGROUND_JOB_ERROR_CODE} before crossing IPC.
 */
export const KNOWN_BACKGROUND_JOB_ERROR_CODES = [
  "provider_unavailable",
  "daily_capacity_reached",
  "gave_up",
  "invalid_payload",
  "unsupported_job_type",
] as const;

/** Known allowlisted background job failure code union. */
export type KnownBackgroundJobErrorCode =
  (typeof KNOWN_BACKGROUND_JOB_ERROR_CODES)[number];

/** Fixed sentinel replacing any unrecognized server error code over IPC. */
export const UNKNOWN_BACKGROUND_JOB_ERROR_CODE = "unknown" as const;

/** Safe error code union allowed to cross the desktop job IPC boundary. */
export type SafeBackgroundJobErrorCode =
  | KnownBackgroundJobErrorCode
  | typeof UNKNOWN_BACKGROUND_JOB_ERROR_CODE;

const KNOWN_ERROR_CODE_SET = new Set<string>(KNOWN_BACKGROUND_JOB_ERROR_CODES);
const SAFE_ERROR_CODE_SET = new Set<string>([
  ...KNOWN_BACKGROUND_JOB_ERROR_CODES,
  UNKNOWN_BACKGROUND_JOB_ERROR_CODE,
]);
const NUMERIC_RESULT_KEYS = new Set<string>([
  "foundCount",
  "notFoundCount",
  "lookupCount",
  "remainingCount",
]);
/** Exact metadata-only column names projected from `public.background_jobs`. */
export const BACKGROUND_JOB_ROW_COLUMNS = [
  "attempt_count",
  "created_at",
  "created_by",
  "dataset_id",
  "error_code",
  "finished_at",
  "heartbeat_at",
  "id",
  "job_type",
  "progress_current",
  "progress_total",
  "result",
  "started_at",
  "status",
  "updated_at",
  "workspace_id",
] as const;

function _isPlainRecord(value: unknown): value is Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return false;
  }
  const proto: unknown = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

function _hasExactKeys(
  options: Readonly<{
    record: Readonly<Record<string, unknown>>;
    keys: readonly string[];
  }>,
): boolean {
  const { record, keys } = options;
  if (Object.keys(record).length !== keys.length) {
    return false;
  }
  return keys.every((key) => {
    return Object.prototype.hasOwnProperty.call(record, key);
  });
}

function _isNonNegativeSafeInt(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

function _parseSafeResultSummary(raw: unknown): Record<string, Json> | null {
  if (!_isPlainRecord(raw)) {
    return null;
  }
  const entries = Object.entries(raw);
  if (entries.length === 0) {
    return null;
  }
  const clean: Record<string, Json> = {};
  const allValid = entries.every(([key, value]) => {
    if (NUMERIC_RESULT_KEYS.has(key) && _isNonNegativeSafeInt(value)) {
      clean[key] = value === 0 ? 0 : value;
      return true;
    }
    if (key === "stoppedReason" && value === "allowance_reached") {
      clean[key] = "allowance_reached";
      return true;
    }
    return false;
  });
  return allValid ? clean : null;
}

function _sanitizeErrorCode(
  code: string | null,
): SafeBackgroundJobErrorCode | null {
  if (code === null) {
    return null;
  }
  return KNOWN_ERROR_CODE_SET.has(code)
    ? (code as KnownBackgroundJobErrorCode)
    : UNKNOWN_BACKGROUND_JOB_ERROR_CODE;
}

function _sanitizeRow(raw: unknown): BackgroundJob.T<"DBRead"> | undefined {
  if (!_isPlainRecord(raw)) {
    return undefined;
  }
  const parsed = BackgroundJobParsers.DBReadSchema.safeParse(raw);
  if (!parsed.success) {
    return undefined;
  }
  const row = parsed.data;
  if (
    !_isNonNegativeSafeInt(row.attempt_count) ||
    !_isNonNegativeSafeInt(row.progress_current) ||
    !_isNonNegativeSafeInt(row.progress_total)
  ) {
    return undefined;
  }
  return {
    attempt_count: row.attempt_count,
    created_at: row.created_at,
    created_by: row.created_by,
    dataset_id: row.dataset_id,
    error_code: _sanitizeErrorCode(row.error_code),
    finished_at: row.finished_at,
    heartbeat_at: row.heartbeat_at,
    id: row.id,
    job_type: row.job_type,
    progress_current: row.progress_current,
    progress_total: row.progress_total,
    result: row.result === null ? null : _parseSafeResultSummary(row.result),
    started_at: row.started_at,
    status: row.status,
    updated_at: row.updated_at,
    workspace_id: row.workspace_id,
  };
}

function _parseWireRow(raw: unknown): BackgroundJob.T<"DBRead"> | undefined {
  if (
    !_isPlainRecord(raw) ||
    !_hasExactKeys({ record: raw, keys: BACKGROUND_JOB_ROW_COLUMNS })
  ) {
    return undefined;
  }
  if (
    raw.error_code !== null &&
    (typeof raw.error_code !== "string" ||
      !SAFE_ERROR_CODE_SET.has(raw.error_code))
  ) {
    return undefined;
  }
  if (raw.result !== null && _parseSafeResultSummary(raw.result) === null) {
    return undefined;
  }
  return _sanitizeRow(raw);
}

/**
 * Row validation, allowlisted summary restriction, and error-code
 * normalization helpers shared by `BackgroundJobWire` and `JobHttp`.
 */
export const BackgroundJobRowHelpers = {
  /** Returns whether `value` is a plain object with no custom prototype. */
  isPlainRecord: _isPlainRecord,

  /** Returns whether `record` contains exactly the keys listed in `keys`. */
  hasExactKeys: _hasExactKeys,

  /** Returns whether `value` is a nonnegative safe integer. */
  isNonNegativeSafeInt: _isNonNegativeSafeInt,

  /**
   * Validates one HTTP DB row and restricts columns, result, and error code.
   */
  sanitizeRow: _sanitizeRow,

  /** Strictly validates one already-sanitized DB row received over IPC. */
  parseWireRow: _parseWireRow,
};
