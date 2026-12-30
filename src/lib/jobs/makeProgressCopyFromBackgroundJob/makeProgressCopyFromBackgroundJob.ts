import { match } from "ts-pattern";
import {
  isKnownBackgroundJobErrorCode,
  UNKNOWN_BACKGROUND_JOB_ERROR_CODE,
} from "$/platform/ipc/contracts/BackgroundJobContracts";
import type { BackgroundJob } from "$/models/jobs/BackgroundJob/BackgroundJob";
import type { SafeBackgroundJobErrorCode } from "$/platform/ipc/contracts/BackgroundJobContracts";

/**
 * Structured, locale-independent progress phase derived from a
 * {@link BackgroundJob.T} row for rendering in the progress panel.
 */
export type BackgroundJobProgressPhase =
  /** Queued and not yet picked up by a worker. */
  | { kind: "waiting" }
  /** Running with `current` of `total` items processed, `0` when unknown. */
  | { kind: "running"; current: number; total: number }
  /** A cancel request is pending for a still-active job. */
  | { kind: "cancelling" }
  /** Completed every item; `foundCount` of `totalCount` were found. */
  | { kind: "succeeded"; foundCount: number; totalCount: number }
  /** Completed early because the allowance ran out with items remaining. */
  | {
      kind: "stoppedAtAllowance";
      foundCount: number;
      totalCount: number;
      remainingCount: number;
    }
  /** Completed without a trustworthy result summary to report counts. */
  | { kind: "finished" }
  /** Stopped by a confirmed cancel request. */
  | { kind: "cancelled" }
  /** Failed with a sanitized, display-safe `errorCode`. */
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

function _isNonNegativeSafeInt(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

function _getSafeErrorCodeFromRawCode(
  errorCode: string | undefined,
): SafeBackgroundJobErrorCode {
  return errorCode !== undefined && isKnownBackgroundJobErrorCode(errorCode)
    ? errorCode
    : UNKNOWN_BACKGROUND_JOB_ERROR_CODE;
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
  const hasValidCounts =
    _isNonNegativeSafeInt(foundCount) &&
    _isNonNegativeSafeInt(notFoundCount) &&
    (remainingCount === undefined || _isNonNegativeSafeInt(remainingCount)) &&
    (lookupCount === undefined || _isNonNegativeSafeInt(lookupCount));
  if (!hasValidCounts) {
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
  return stoppedReason === undefined && effectiveRemaining === 0
    ? { kind: "succeeded", foundCount, totalCount }
    : { kind: "finished" };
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
    .returnType<BackgroundJobProgressPhase>()
    .with("queued", () => {
      return isCancelling ? { kind: "cancelling" } : { kind: "waiting" };
    })
    .with("running", () => {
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
    .with("succeeded", () => {
      return _makeSucceededPhase(job.result);
    })
    .with("cancelled", () => {
      return { kind: "cancelled" };
    })
    .with("failed", () => {
      return {
        kind: "failed",
        errorCode: _getSafeErrorCodeFromRawCode(job.errorCode),
      };
    })
    .exhaustive();

  return { jobType: job.jobType, phase };
}
