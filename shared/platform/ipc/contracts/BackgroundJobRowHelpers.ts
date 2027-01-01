import { isDefined, isPlainObject } from "@avandar/utils";
import { z } from "zod";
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
  "geocoding_reconciliation_required",
  "geocoding_settings_changed",
  "geocoding_store_unavailable",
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

const UUID_SCHEMA = z.uuid();
const KNOWN_ERROR_CODE_SET = new Set<string>(KNOWN_BACKGROUND_JOB_ERROR_CODES);

/**
 * Returns whether `code` is one of {@link KNOWN_BACKGROUND_JOB_ERROR_CODES}.
 *
 * Use it wherever a raw error code must be narrowed before choosing copy or
 * crossing IPC, for example when mapping a failed row to a message.
 */
export function isKnownBackgroundJobErrorCode(
  code: string,
): code is KnownBackgroundJobErrorCode {
  return KNOWN_ERROR_CODE_SET.has(code);
}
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

function _isValidUuid(value: unknown): value is string {
  return typeof value === "string" && UUID_SCHEMA.safeParse(value).success;
}

function _isNonNegativeSafeInt(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

function _makeAllowedResultEntry(
  entry: readonly [string, unknown],
): [string, Json] | undefined {
  const [key, value] = entry;
  if (NUMERIC_RESULT_KEYS.has(key) && _isNonNegativeSafeInt(value)) {
    return [key, value === 0 ? 0 : value];
  }
  return key === "stoppedReason" && value === "allowance_reached"
    ? [key, "allowance_reached"]
    : undefined;
}

function _parseSafeResultSummary(
  raw: unknown,
): Record<string, Json> | undefined {
  if (!isPlainObject(raw)) {
    return undefined;
  }
  const allowedEntries = Object.entries(raw).map(_makeAllowedResultEntry);
  return allowedEntries.length > 0 && allowedEntries.every(isDefined)
    ? Object.fromEntries(allowedEntries)
    : undefined;
}

function _sanitizeErrorCode(
  code: string | null,
): SafeBackgroundJobErrorCode | null {
  if (code === null) {
    return null;
  }
  return isKnownBackgroundJobErrorCode(code)
    ? code
    : UNKNOWN_BACKGROUND_JOB_ERROR_CODE;
}

function _sanitizeRow(raw: unknown): BackgroundJob.T<"DBRead"> | undefined {
  if (!isPlainObject(raw)) {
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
    result:
      row.result === null
        ? null
        : (_parseSafeResultSummary(row.result) ?? null),
    started_at: row.started_at,
    status: row.status,
    updated_at: row.updated_at,
    workspace_id: row.workspace_id,
  };
}

function _parseWireRow(raw: unknown): BackgroundJob.T<"DBRead"> | undefined {
  if (
    !isPlainObject(raw) ||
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
  if (
    raw.result !== null &&
    _parseSafeResultSummary(raw.result) === undefined
  ) {
    return undefined;
  }
  return _sanitizeRow(raw);
}

/**
 * Row validation, allowlisted summary restriction, and error-code
 * normalization helpers used by `BackgroundJobWire`, whose shape checks
 * `BackgroundJobStartHelpers`, `JobHttpStartHelpers` and
 * `JobHttpTransportHelpers` also use. `JobHttpTransportHelpers` and
 * `BackgroundJobContracts` import this file's shared constants.
 */
export const BackgroundJobRowHelpers = {
  /** Returns whether `value` is a plain object with no custom prototype. */
  isPlainRecord: isPlainObject,

  /** Returns whether `record` contains exactly the keys listed in `keys`. */
  hasExactKeys: _hasExactKeys,

  /** Returns whether `value` is a syntactically valid RFC UUID string. */
  isValidUuid: _isValidUuid,

  /** Returns whether `value` is a nonnegative safe integer. */
  isNonNegativeSafeInt: _isNonNegativeSafeInt,

  /**
   * Validates one HTTP DB row and restricts columns, result, and error code.
   */
  sanitizeRow: _sanitizeRow,

  /** Strictly validates one already-sanitized DB row received over IPC. */
  parseWireRow: _parseWireRow,
};
