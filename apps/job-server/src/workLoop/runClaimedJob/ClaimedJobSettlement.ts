import { describeErrorForLog } from "@job-server/logging/describeErrorForLog";
import { retryJobStoreWrite } from "@job-server/workLoop/retryJobStoreWrite";
import { MAX_JOB_ATTEMPTS } from "@job-server/workLoop/workLoop.constants";
import type { JobHandlerOutcome } from "@job-server/jobHandlers/JobHandler.types";
import type { ClaimedJob, JobStore } from "@job-server/jobStore/JobStore.types";
import type { JobServerLogger } from "@job-server/logging/JobServerLogger.types";
import type { RunningJobTracker } from "@job-server/workLoop/createRunningJobTracker";

/** Outcome observed after a claimed handler settles or exceeds abort grace. */
export type ClaimedJobRunResult =
  | { kind: "returned"; outcome: JobHandlerOutcome }
  | { kind: "threw"; error: unknown }
  | { kind: "unresponsive" };

/** Shared store and logging collaborators used when settling a claimed job. */
export type ClaimedJobSettlementContext = {
  claimedJob: ClaimedJob;
  jobStore: JobStore;
  logger: JobServerLogger;
  finishRetryDelayMs: number;
};

type SettleClaimedJobRunOptions = ClaimedJobSettlementContext & {
  shutdownSignal: AbortSignal;
  runResult: ClaimedJobRunResult;
  tracker: RunningJobTracker;
};

async function _finishWithRetry(
  options: Readonly<
    ClaimedJobSettlementContext & { outcome: JobHandlerOutcome }
  >,
): Promise<void> {
  const { job, claimId } = options.claimedJob;
  await retryJobStoreWrite({
    jobId: job.id,
    operation: "finish",
    logger: options.logger,
    baseDelayMs: options.finishRetryDelayMs,
    write: (signal) => {
      return options.jobStore.finish({
        jobId: job.id,
        claimId,
        outcome: options.outcome,
        signal,
      });
    },
  });
}

async function _settleShutdownRun(
  options: Readonly<SettleClaimedJobRunOptions>,
): Promise<void> {
  const { job } = options.claimedJob;
  if (
    options.runResult.kind === "returned" &&
    options.runResult.outcome.status !== "cancelled"
  ) {
    await _finishWithRetry({ ...options, outcome: options.runResult.outcome });
    return;
  }
  if (
    options.runResult.kind === "threw" &&
    options.runResult.error !== options.shutdownSignal.reason
  ) {
    options.logger.warn(
      { jobId: job.id, ...describeErrorForLog(options.runResult.error) },
      "The job's handler threw a non-abort error during shutdown.",
    );
  }
  if (options.runResult.kind === "unresponsive") {
    options.logger.warn(
      { jobId: job.id },
      "The job's handler did not stop in time during shutdown.",
    );
  }
  await _releaseClaimedJobForShutdown({
    ...options,
    state: options.tracker.getLatestState(),
  });
}

async function _settleInactivityTimeout(
  options: Readonly<SettleClaimedJobRunOptions>,
): Promise<void> {
  const { job } = options.claimedJob;
  options.logger.error(
    {
      jobId: job.id,
      attemptCount: job.attemptCount,
      reason: "inactivity_timeout",
    },
    "The job's handler stopped making progress.",
  );
  if (job.attemptCount >= MAX_JOB_ATTEMPTS) {
    await _finishWithRetry({
      ...options,
      outcome: { status: "failed", errorCode: "gave_up" },
    });
  }
}

async function _settleThrownRun(
  options: Readonly<SettleClaimedJobRunOptions & { error: unknown }>,
): Promise<void> {
  const { job } = options.claimedJob;
  options.logger.error(
    {
      jobId: job.id,
      attemptCount: job.attemptCount,
      ...describeErrorForLog(options.error),
    },
    "The job's handler threw.",
  );
  if (job.attemptCount >= MAX_JOB_ATTEMPTS) {
    await _finishWithRetry({
      ...options,
      outcome: { status: "failed", errorCode: "gave_up" },
    });
  }
}

async function _releaseClaimedJobForShutdown(
  options: Readonly<ClaimedJobSettlementContext & { state: unknown }>,
): Promise<void> {
  const { job, claimId } = options.claimedJob;
  options.logger.info(
    { jobId: job.id },
    "Releasing the job because the server is shutting down.",
  );
  await retryJobStoreWrite({
    jobId: job.id,
    operation: "release",
    logger: options.logger,
    baseDelayMs: options.finishRetryDelayMs,
    write: (signal) => {
      return options.jobStore.release({
        jobId: job.id,
        claimId,
        state: options.state,
        signal,
      });
    },
  });
}

async function _finishClaimedJobAsFailed(
  options: Readonly<ClaimedJobSettlementContext & { errorCode: string }>,
): Promise<void> {
  const { job } = options.claimedJob;
  options.logger.error(
    { jobId: job.id, jobType: job.jobType, errorCode: options.errorCode },
    "The job cannot run.",
  );
  await _finishWithRetry({
    ...options,
    outcome: { status: "failed", errorCode: options.errorCode },
  });
}

async function _settleClaimedJobRun(
  options: Readonly<SettleClaimedJobRunOptions>,
): Promise<void> {
  if (options.tracker.hasLostOwnership()) {
    // Another claimant or user cancellation owns authoritative database state.
    return;
  }
  if (options.tracker.didTimeOutForInactivity()) {
    await _settleInactivityTimeout(options);
    return;
  }
  if (options.shutdownSignal.aborted) {
    await _settleShutdownRun(options);
    return;
  }
  if (options.runResult.kind === "threw") {
    await _settleThrownRun({ ...options, error: options.runResult.error });
    return;
  }
  if (options.runResult.kind === "returned") {
    await _finishWithRetry({ ...options, outcome: options.runResult.outcome });
  }
}

/**
 * Settles a claimed job on shutdown, execution failure, or handler completion.
 */
export const ClaimedJobSettlement = {
  /**
   * Releases a claimed job back to the queue during shutdown with its latest
   * intended state snapshot. Called by `runClaimedJob` and
   * `settleClaimedJobRun`.
   */
  releaseClaimedJobForShutdown: _releaseClaimedJobForShutdown,
  /**
   * Finishes a claimed job that cannot start (unsupported job type or invalid
   * payload) with a fixed error code. Called by `runClaimedJob`.
   */
  finishClaimedJobAsFailed: _finishClaimedJobAsFailed,
  /**
   * Settles a completed, thrown, timed-out, or aborted job run, skipping queue
   * mutations whenever claim ownership was lost. Called by `runClaimedJob`.
   */
  settleClaimedJobRun: _settleClaimedJobRun,
};
