import { describeErrorForLog } from "@job-server/logging/describeErrorForLog";
import { createRunningJobTracker } from "@job-server/workLoop/createRunningJobTracker";
import { retryJobStoreWrite } from "@job-server/workLoop/retryJobStoreWrite";
import {
  FINISH_RETRY_BASE_DELAY_MS,
  HANDLER_INACTIVITY_TIMEOUT_MS,
  MAX_JOB_ATTEMPTS,
  UNRESPONSIVE_HANDLER_GRACE_MS,
} from "@job-server/workLoop/workLoop.constants";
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
  inactivityTimeoutMs?: number;
  unresponsiveGraceMs?: number;
  finishRetryDelayMs?: number;
};

type RunResult =
  | { kind: "returned"; outcome: JobHandlerOutcome }
  | { kind: "threw"; error: unknown }
  | { kind: "unresponsive" };

type RunWithAbortGraceOptions = {
  preparedRun: PreparedJobRun;
  tracker: RunningJobTracker;
  claimedJob: ClaimedJob;
  runSignal: AbortSignal;
  unresponsiveGraceMs: number;
};

type SettlementContext = {
  claimedJob: ClaimedJob;
  jobStore: JobStore;
  logger: JobServerLogger;
  finishRetryDelayMs: number;
};

type SettleOptions = SettlementContext & {
  shutdownSignal: AbortSignal;
  runResult: RunResult;
  tracker: RunningJobTracker;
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

function _startHandlerSafely(
  options: Readonly<RunWithAbortGraceOptions>,
): Promise<RunResult> {
  try {
    // Attach handlers immediately so an abandoned handler never leaks an
    // unhandled rejection after the abort grace window closes.
    return options
      .preparedRun({
        job: options.claimedJob.job,
        reportProgress: options.tracker.reportProgress,
        saveState: options.tracker.saveState,
        shutdownSignal: options.runSignal,
      })
      .then(
        (outcome): RunResult => {
          return { kind: "returned", outcome };
        },
        (error: unknown): RunResult => {
          return { kind: "threw", error };
        },
      );
  } catch (error) {
    return Promise.resolve({ kind: "threw", error });
  }
}

function _runWithAbortGrace(
  options: Readonly<RunWithAbortGraceOptions>,
): Promise<RunResult> {
  const settledHandler = _startHandlerSafely(options);
  return new Promise((resolve) => {
    let graceTimer: ReturnType<typeof setTimeout> | undefined;
    let isDone = false;

    const complete = (result: RunResult) => {
      if (isDone) {
        return;
      }
      isDone = true;
      clearTimeout(graceTimer);
      graceTimer = undefined;
      options.runSignal.removeEventListener("abort", onAbort);
      resolve(result);
    };
    const onAbort = () => {
      if (isDone || graceTimer !== undefined) {
        return;
      }
      graceTimer = setTimeout(() => {
        complete({ kind: "unresponsive" });
      }, options.unresponsiveGraceMs);
    };

    if (options.runSignal.aborted) {
      onAbort();
    } else {
      options.runSignal.addEventListener("abort", onAbort, { once: true });
    }
    void settledHandler.then(complete);
  });
}

async function _finishWithRetry(
  options: Readonly<SettlementContext & { outcome: JobHandlerOutcome }>,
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

async function _releaseForShutdown(
  options: Readonly<SettlementContext & { state: unknown }>,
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

async function _settleShutdownRun(
  options: Readonly<SettleOptions>,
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
  await _releaseForShutdown({
    ...options,
    state: options.tracker.getLatestState(),
  });
}

async function _settleInactivityTimeout(
  options: Readonly<SettleOptions>,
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
  options: Readonly<SettleOptions & { error: unknown }>,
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

async function _settleRun(options: Readonly<SettleOptions>): Promise<void> {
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

async function _finishAsFailed(
  options: Readonly<SettlementContext & { errorCode: string }>,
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

function _buildTrackerForRun(
  options: Readonly<{
    runOptions: Readonly<RunClaimedJobOptions>;
    initialState: unknown;
    runAbortController: AbortController;
    runSignal: AbortSignal;
  }>,
): RunningJobTracker {
  const { runOptions, runAbortController, runSignal } = options;
  const { claimedJob } = runOptions;
  return createRunningJobTracker({
    jobStore: runOptions.jobStore,
    jobId: claimedJob.job.id,
    claimId: claimedJob.claimId,
    initialState: options.initialState,
    initialProgress: {
      current: claimedJob.job.progressCurrent,
      total: claimedJob.job.progressTotal,
    },
    heartbeatIntervalMs: runOptions.heartbeatIntervalMs,
    inactivityTimeoutMs:
      runOptions.inactivityTimeoutMs ?? HANDLER_INACTIVITY_TIMEOUT_MS,
    unresponsiveGraceMs:
      runOptions.unresponsiveGraceMs ?? UNRESPONSIVE_HANDLER_GRACE_MS,
    logger: runOptions.logger,
    runSignal,
    onAbort: (reason) => {
      if (!runAbortController.signal.aborted) {
        runAbortController.abort(new Error(`Job run aborted: ${reason}.`));
      }
    },
  });
}

async function _executePreparedRun(
  options: Readonly<{
    runOptions: Readonly<RunClaimedJobOptions>;
    settlement: Readonly<SettlementContext>;
    preparedRun: PreparedJobRun;
    initialState: unknown;
  }>,
): Promise<void> {
  const { runOptions, settlement } = options;
  const unresponsiveGraceMs =
    runOptions.unresponsiveGraceMs ?? UNRESPONSIVE_HANDLER_GRACE_MS;
  const runAbortController = new AbortController();
  const runSignal = AbortSignal.any([
    runOptions.shutdownSignal,
    runAbortController.signal,
  ]);
  const tracker = _buildTrackerForRun({
    runOptions,
    initialState: options.initialState,
    runAbortController,
    runSignal,
  });
  let runResult: RunResult;
  try {
    runResult = await _runWithAbortGrace({
      preparedRun: options.preparedRun,
      tracker,
      claimedJob: runOptions.claimedJob,
      runSignal,
      unresponsiveGraceMs,
    });
  } finally {
    await tracker.stop();
  }
  await _settleRun({
    ...settlement,
    shutdownSignal: runOptions.shutdownSignal,
    runResult,
    tracker,
  });
}

/**
 * Runs one claimed job with periodic heartbeats, inactivity timeout, bounded
 * abort grace, serialized checkpoint saves, and claim-fenced settlement.
 *
 * Use it inside the job server work loop after claiming a job from the store.
 */
export async function runClaimedJob(
  options: Readonly<RunClaimedJobOptions>,
): Promise<void> {
  const { claimedJob } = options;
  const settlement: SettlementContext = {
    claimedJob,
    jobStore: options.jobStore,
    logger: options.logger,
    finishRetryDelayMs:
      options.finishRetryDelayMs ?? FINISH_RETRY_BASE_DELAY_MS,
  };
  if (options.shutdownSignal.aborted) {
    await _releaseForShutdown({ ...settlement, state: claimedJob.state });
    return;
  }
  const handler = options.handlerRegistry.get(claimedJob.job.jobType);
  if (!handler) {
    await _finishAsFailed({ ...settlement, errorCode: "unsupported_job_type" });
    return;
  }
  const initialState = structuredClone(claimedJob.state);
  const preparedRun = _prepareRun({ handler, claimedJob });
  if (!preparedRun) {
    await _finishAsFailed({ ...settlement, errorCode: "invalid_payload" });
    return;
  }
  await _executePreparedRun({
    runOptions: options,
    settlement,
    preparedRun,
    initialState,
  });
}
