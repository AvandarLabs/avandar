import { describeErrorForLog } from "@job-server/logging/describeErrorForLog";
import { createRunningJobTracker } from "@job-server/workLoop/createRunningJobTracker";
import { MAX_JOB_ATTEMPTS } from "@job-server/workLoop/workLoop.constants";
import type { BackgroundJob } from "$/models/jobs/BackgroundJob/BackgroundJob";
import type { JobHandlerRegistry } from "@job-server/jobHandlers/createJobHandlerRegistry/createJobHandlerRegistry";
import type {
  JobHandlerOutcome,
  PreparedJobRun,
  RegisteredJobHandler,
} from "@job-server/jobHandlers/JobHandler.types";
import type { ClaimedJob, JobStore } from "@job-server/jobStore/JobStore.types";
import type { JobServerLogger } from "@job-server/logging/JobServerLogger.types";
import type { RunningJobTracker } from "@job-server/workLoop/createRunningJobTracker";

type RunClaimedJobOptions = {
  claimedJob: ClaimedJob;
  handlerRegistry: JobHandlerRegistry;
  jobStore: JobStore;
  logger: JobServerLogger;
  shutdownSignal: AbortSignal;
  heartbeatIntervalMs: number;
};

type RunResult =
  | { didThrow: false; outcome: JobHandlerOutcome }
  | { didThrow: true; error: unknown };

type SettleOptions = RunClaimedJobOptions & {
  runResult: RunResult;
  tracker: RunningJobTracker;
};

type ReleaseForShutdownOptions = {
  jobId: BackgroundJob.Id;
  claimId: string;
  state: unknown;
  jobStore: JobStore;
  logger: JobServerLogger;
};

function _prepareRun(
  options: Readonly<{ handler: RegisteredJobHandler; claimedJob: ClaimedJob }>,
): PreparedJobRun | undefined {
  try {
    return options.handler.prepare({
      payload: options.claimedJob.payload,
      state: options.claimedJob.state,
    });
  } catch {
    return undefined;
  }
}

async function _runToResult(
  options: Readonly<{
    preparedRun: PreparedJobRun;
    tracker: RunningJobTracker;
    claimedJob: ClaimedJob;
    shutdownSignal: AbortSignal;
  }>,
): Promise<RunResult> {
  try {
    const outcome = await options.preparedRun({
      job: options.claimedJob.job,
      reportProgress: options.tracker.reportProgress,
      saveState: options.tracker.saveState,
      shutdownSignal: options.shutdownSignal,
    });
    return { didThrow: false, outcome };
  } catch (error) {
    return { didThrow: true, error };
  }
}

async function _releaseForShutdown(
  options: Readonly<ReleaseForShutdownOptions>,
): Promise<void> {
  options.logger.info(
    { jobId: options.jobId },
    "Releasing the job because the server is shutting down.",
  );
  await options.jobStore.release({
    jobId: options.jobId,
    claimId: options.claimId,
    state: options.state,
  });
}

/**
 * A handler threw. During shutdown the job goes back to the queue. On the
 * last attempt it is given up. Otherwise it stays running, its heartbeat goes
 * stale, and a later claim retries it.
 */
async function _settleThrownRun(
  options: Readonly<SettleOptions & { error: unknown }>,
): Promise<void> {
  const { job, claimId } = options.claimedJob;
  if (options.shutdownSignal.aborted) {
    if (options.error !== options.shutdownSignal.reason) {
      options.logger.warn(
        { jobId: job.id, ...describeErrorForLog(options.error) },
        "The job's handler threw a non-abort error during shutdown.",
      );
    }
    await _releaseForShutdown({
      jobId: job.id,
      claimId,
      state: options.tracker.getLatestState(),
      jobStore: options.jobStore,
      logger: options.logger,
    });
    return;
  }
  options.logger.error(
    {
      jobId: job.id,
      attemptCount: job.attemptCount,
      ...describeErrorForLog(options.error),
    },
    "The job's handler threw.",
  );
  if (job.attemptCount >= MAX_JOB_ATTEMPTS) {
    await options.jobStore.finish({
      jobId: job.id,
      claimId,
      outcome: { status: "failed", errorCode: "gave_up" },
    });
  }
}

async function _settleRun(options: Readonly<SettleOptions>): Promise<void> {
  const { job, claimId } = options.claimedJob;
  if (options.tracker.isCancelled()) {
    await options.jobStore.finish({
      jobId: job.id,
      claimId,
      outcome: { status: "cancelled" },
    });
    return;
  }
  if (options.runResult.didThrow) {
    await _settleThrownRun({ ...options, error: options.runResult.error });
    return;
  }
  await options.jobStore.finish({
    jobId: job.id,
    claimId,
    outcome: options.runResult.outcome,
  });
}

async function _finishAsFailed(
  options: Readonly<{
    claimedJob: ClaimedJob;
    jobStore: JobStore;
    logger: JobServerLogger;
    errorCode: string;
  }>,
): Promise<void> {
  const { job, claimId } = options.claimedJob;
  options.logger.error(
    { jobId: job.id, jobType: job.jobType, errorCode: options.errorCode },
    "The job cannot run.",
  );
  await options.jobStore.finish({
    jobId: job.id,
    claimId,
    outcome: { status: "failed", errorCode: options.errorCode },
  });
}

/**
 * Runs one claimed job to completion and records how it ended: finished,
 * released back to the queue on shutdown, or left for a later retry.
 *
 * Use it inside the job server work loop after claiming a job from the store.
 */
export async function runClaimedJob(
  options: Readonly<RunClaimedJobOptions>,
): Promise<void> {
  const { claimedJob } = options;
  if (options.shutdownSignal.aborted) {
    await _releaseForShutdown({
      jobId: claimedJob.job.id,
      claimId: claimedJob.claimId,
      state: claimedJob.state,
      jobStore: options.jobStore,
      logger: options.logger,
    });
    return;
  }
  const handler = options.handlerRegistry.get(claimedJob.job.jobType);
  if (!handler) {
    await _finishAsFailed({ ...options, errorCode: "unsupported_job_type" });
    return;
  }
  const preparedRun = _prepareRun({ handler, claimedJob });
  if (!preparedRun) {
    await _finishAsFailed({ ...options, errorCode: "invalid_payload" });
    return;
  }
  const tracker = createRunningJobTracker({
    jobStore: options.jobStore,
    jobId: claimedJob.job.id,
    claimId: claimedJob.claimId,
    initialState: claimedJob.state,
    initialProgress: {
      current: claimedJob.job.progressCurrent,
      total: claimedJob.job.progressTotal,
    },
    heartbeatIntervalMs: options.heartbeatIntervalMs,
    logger: options.logger,
    shutdownSignal: options.shutdownSignal,
  });
  let runResult: RunResult;
  try {
    runResult = await _runToResult({ ...options, preparedRun, tracker });
  } finally {
    await tracker.stop();
  }
  await _settleRun({ ...options, runResult, tracker });
}
