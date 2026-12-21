import { z } from "zod";
import { BackgroundJobParsers } from "$/models/jobs/BackgroundJob/BackgroundJob";
import { Constants } from "$/types/database.types";
import type { BackgroundJob } from "$/models/jobs/BackgroundJob/BackgroundJob";
import type {
  ClaimNextResult,
  UnparseableClaimErrorCode,
} from "@job-server/jobStore/JobStore.types";

const UuidSchema = z.uuid();
const KnownJobTypeSchema = z.enum(Constants.public.Enums.background_jobs__type);

function _isPlainObject(value: unknown): value is Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return false;
  }
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function _classifyUnparseableJob(
  job: Readonly<Record<string, unknown>>,
): UnparseableClaimErrorCode {
  if (
    typeof job.job_type === "string" &&
    job.job_type.trim() !== "" &&
    !KnownJobTypeSchema.safeParse(job.job_type).success
  ) {
    return "unsupported_job_type";
  }
  return "invalid_payload";
}

function _parseUnparseableClaim(
  options: Readonly<{ rawJob: unknown; claimId: string }>,
): ClaimNextResult {
  if (!_isPlainObject(options.rawJob)) {
    throw new Error("Claimed job row does not contain a job object.");
  }
  const parsedJobId = UuidSchema.safeParse(options.rawJob.id);
  if (!parsedJobId.success) {
    throw new Error("Claimed job row is missing a valid job id.");
  }
  return {
    kind: "unparseable",
    jobId: parsedJobId.data as BackgroundJob.Id,
    claimId: options.claimId,
    errorCode: _classifyUnparseableJob(options.rawJob),
  };
}

/**
 * Reads what `background_jobs__claim_next` returns: no rows when there was
 * nothing to claim, a parsed `ClaimedJob` with its private `claimId`, or an
 * `unparseable` result when strict schema parsing fails on a row that still
 * carries a trusted `(jobId, claimId)` pair. Throws on unexpected shapes or
 * missing IDs so callers never guess which row to mutate.
 *
 * Called by `createSupabaseJobStore` when claiming the next job.
 */
export function parseClaimedJobRows(
  rows: unknown,
): ClaimNextResult | undefined {
  if (!Array.isArray(rows) || rows.length > 1) {
    throw new Error("Expected zero or one claimed job row.");
  }
  if (rows.length === 0) {
    return undefined;
  }
  const [claimRow] = rows;
  if (!_isPlainObject(claimRow)) {
    throw new Error("Claimed job row is not a plain object.");
  }
  const parsedClaimId = UuidSchema.safeParse(claimRow.claim_id);
  if (!parsedClaimId.success) {
    throw new Error("Claimed job row is missing a valid claim_id.");
  }
  const parsedJob = BackgroundJobParsers.DBReadSchema.safeParse(claimRow.job);
  if (!parsedJob.success) {
    return _parseUnparseableClaim({
      rawJob: claimRow.job,
      claimId: parsedClaimId.data,
    });
  }
  return {
    kind: "claimed",
    claimedJob: {
      job: BackgroundJobParsers.fromDBReadToModelRead(parsedJob.data),
      payload: claimRow.payload,
      state: claimRow.state ?? {},
      claimId: parsedClaimId.data,
    },
  };
}
