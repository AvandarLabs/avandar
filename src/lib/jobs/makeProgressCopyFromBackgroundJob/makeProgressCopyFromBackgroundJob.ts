import { match } from "ts-pattern";
import {
  KNOWN_BACKGROUND_JOB_ERROR_CODES,
  UNKNOWN_BACKGROUND_JOB_ERROR_CODE,
} from "$/platform/ipc/contracts/BackgroundJobContracts";
import type { BackgroundJob } from "$/models/jobs/BackgroundJob/BackgroundJob";
import type {
  KnownBackgroundJobErrorCode,
  SafeBackgroundJobErrorCode,
} from "$/platform/ipc/contracts/BackgroundJobContracts";

/**
 * Structured, locale-independent progress phase derived from a
 * {@link BackgroundJob.T} row for rendering in the progress panel.
 */
export type BackgroundJobProgressPhase =
  | { kind: "waiting" }
  | { kind: "running"; current: number; total: number }
  | { kind: "cancelling" }
  | { kind: "succeeded"; foundCount: number; totalCount: number }
  | {
      kind: "stoppedAtAllowance";
      foundCount: number;
      totalCount: number;
      remainingCount: number;
    }
  | { kind: "finished" }
  | { kind: "cancelled" }
  | { kind: "failed"; errorCode: SafeBackgroundJobErrorCode };

/**
 * Structured progress descriptor pairing a job type with its derived
 * {@link BackgroundJobProgressPhase} so UI components can translate it
 * reactively on locale changes.
 */
export type BackgroundJobProgressCopy = {
  jobType: BackgroundJob.JobType;
  phase: BackgroundJobProgressPhase;
};

const KNOWN_ERROR_CODE_SET = new Set<string>(KNOWN_BACKGROUND_JOB_ERROR_CODES);

function _isNonNegativeSafeInt(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

function _toSafeErrorCode(
  errorCode: string | undefined,
): SafeBackgroundJobErrorCode {
  if (errorCode !== undefined && KNOWN_ERROR_CODE_SET.has(errorCode)) {
    return errorCode as KnownBackgroundJobErrorCode;
  }
  return UNKNOWN_BACKGROUND_JOB_ERROR_CODE;
}

function _makeSucceededPhase(
  result: BackgroundJob.Result | undefined,
): BackgroundJobProgressPhase {
  if (result === undefined || Array.isArray(result)) {
    return { kind: "finished" };
  }
  const {
    foundCount,
    notFoundCount,
    remainingCount,
    lookupCount,
    stoppedReason,
  } = result;
  if (
    !_isNonNegativeSafeInt(foundCount) ||
    !_isNonNegativeSafeInt(notFoundCount)
  ) {
    return { kind: "finished" };
  }
  if (remainingCount !== undefined && !_isNonNegativeSafeInt(remainingCount)) {
    return { kind: "finished" };
  }
  if (lookupCount !== undefined && !_isNonNegativeSafeInt(lookupCount)) {
    return { kind: "finished" };
  }
  const effectiveRemaining = remainingCount ?? 0;
  const totalCount = foundCount + notFoundCount + effectiveRemaining;
  if (!Number.isSafeInteger(totalCount)) {
    return { kind: "finished" };
  }
  if (stoppedReason === "allowance_reached" && effectiveRemaining > 0) {
    return {
      kind: "stoppedAtAllowance",
      foundCount,
      totalCount,
      remainingCount: effectiveRemaining,
    };
  }
  if (stoppedReason === undefined && effectiveRemaining === 0) {
    return { kind: "succeeded", foundCount, totalCount };
  }
  return { kind: "finished" };
}

/**
 * Converts a {@link BackgroundJob.T} row and pending-cancellation flag into a
 * structured {@link BackgroundJobProgressCopy} without formatting prose.
 *
 * Use it wherever background job state is projected into UI state, such as
 * storing a job entry in `JobProgressStore` for reactive translation.
 */
export function makeProgressCopyFromBackgroundJob(
  options: Readonly<{ job: BackgroundJob.T; isCancelling?: boolean }>,
): BackgroundJobProgressCopy {
  const { job, isCancelling = false } = options;
  const phase = match(job.status)
    .with("queued", (): BackgroundJobProgressPhase => {
      return isCancelling ? { kind: "cancelling" } : { kind: "waiting" };
    })
    .with("running", (): BackgroundJobProgressPhase => {
      if (isCancelling) {
        return { kind: "cancelling" };
      }
      return {
        kind: "running",
        current: _isNonNegativeSafeInt(job.progressCurrent)
          ? job.progressCurrent
          : 0,
        total: _isNonNegativeSafeInt(job.progressTotal) ? job.progressTotal : 0,
      };
    })
    .with("succeeded", (): BackgroundJobProgressPhase => {
      return _makeSucceededPhase(job.result);
    })
    .with("cancelled", (): BackgroundJobProgressPhase => {
      return { kind: "cancelled" };
    })
    .with("failed", (): BackgroundJobProgressPhase => {
      return {
        kind: "failed",
        errorCode: _toSafeErrorCode(job.errorCode),
      };
    })
    .exhaustive();

  return { jobType: job.jobType, phase };
}
