import { createRunningJobTracker } from "@job-server/workLoop/createRunningJobTracker";
import { ClaimedJobSettlement } from "@job-server/workLoop/runClaimedJob/ClaimedJobSettlement";
import {
  FINISH_RETRY_BASE_DELAY_MS,
  HANDLER_INACTIVITY_TIMEOUT_MS,
  UNRESPONSIVE_HANDLER_GRACE_MS,
} from "@job-server/workLoop/workLoop.constants";
import type { JobHandlerRegistry } from "@job-server/jobHandlers/createJobHandlerRegistry/createJobHandlerRegistry";
import type { GeocodeDatasetStore } from "@job-server/jobHandlers/geocodeDataset/GeocodeDatasetJob.types";
import type {
  PreparedJobRun,
  RegisteredJobHandler,
} from "@job-server/jobHandlers/JobHandler.types";
import type { ClaimedJob, JobStore } from "@job-server/jobStore/JobStore.types";
import type { JobServerLogger } from "@job-server/logging/JobServerLogger.types";
import type { RunningJobTracker } from "@job-server/workLoop/createRunningJobTracker";
import type {
  ClaimedJobRunResult,
  ClaimedJobSettlementContext,
} from "@job-server/workLoop/runClaimedJob/ClaimedJobSettlement";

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

type RunWithAbortGraceOptions = {
  preparedRun: PreparedJobRun;
  tracker: RunningJobTracker;
  claimedJob: ClaimedJob;
  runSignal: AbortSignal;
  unresponsiveGraceMs: number;
  geocodeStore?: GeocodeDatasetStore;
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
): Promise<ClaimedJobRunResult> {
  try {
    // Attach handlers immediately so an abandoned handler never leaks an
    // unhandled rejection after the abort grace window closes.
    return options
      .preparedRun({
        job: options.claimedJob.job,
        reportProgress: options.tracker.reportProgress,
        saveState: options.tracker.saveState,
        shutdownSignal: options.runSignal,
        ...(options.geocodeStore === undefined
          ? {}
          : { geocodeStore: options.geocodeStore }),
      })
      .then(
        (outcome): ClaimedJobRunResult => {
          return { kind: "returned", outcome };
        },
        (error: unknown): ClaimedJobRunResult => {
          return { kind: "threw", error };
        },
      );
  } catch (error) {
    return Promise.resolve({ kind: "threw", error });
  }
}

function _runWithAbortGrace(
  options: Readonly<RunWithAbortGraceOptions>,
): Promise<ClaimedJobRunResult> {
  const settledHandler = _startHandlerSafely(options);
  return new Promise((resolve) => {
    let graceTimer: ReturnType<typeof setTimeout> | undefined;
    let isDone = false;

    const complete = (result: ClaimedJobRunResult) => {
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

function _bindGeocodeStoreForRun(
  options: Readonly<{
    runOptions: Readonly<RunClaimedJobOptions>;
    runSignal: AbortSignal;
    tracker: RunningJobTracker;
  }>,
): GeocodeDatasetStore | undefined {
  const { claimedJob, jobStore } = options.runOptions;
  if (
    claimedJob.job.jobType !== "geocode_dataset" ||
    jobStore.bindGeocodeRun === undefined
  ) {
    return undefined;
  }
  return jobStore.bindGeocodeRun({
    jobId: claimedJob.job.id,
    claimId: claimedJob.claimId,
    signal: options.runSignal,
    onLost: options.tracker.markOwnershipLost,
  });
}

type RunTrackedHandlerOptions = {
  runOptions: Readonly<RunClaimedJobOptions>;
  preparedRun: PreparedJobRun;
  tracker: RunningJobTracker;
  runAbortController: AbortController;
  runSignal: AbortSignal;
};

async function _runTrackedHandler(
  options: Readonly<RunTrackedHandlerOptions>,
): Promise<ClaimedJobRunResult> {
  const { runOptions, tracker, runAbortController, runSignal } = options;
  try {
    const geocodeStore = _bindGeocodeStoreForRun({
      runOptions,
      runSignal,
      tracker,
    });
    return await _runWithAbortGrace({
      preparedRun: options.preparedRun,
      tracker,
      claimedJob: runOptions.claimedJob,
      runSignal,
      unresponsiveGraceMs:
        runOptions.unresponsiveGraceMs ?? UNRESPONSIVE_HANDLER_GRACE_MS,
      geocodeStore,
    });
  } finally {
    await tracker.stop();
    if (!runAbortController.signal.aborted) {
      runAbortController.abort(new Error("Job run stopped."));
    }
  }
}

async function _executePreparedRun(
  options: Readonly<{
    runOptions: Readonly<RunClaimedJobOptions>;
    settlement: Readonly<ClaimedJobSettlementContext>;
    preparedRun: PreparedJobRun;
    initialState: unknown;
  }>,
): Promise<void> {
  const { runOptions, settlement } = options;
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
  const runResult = await _runTrackedHandler({
    runOptions,
    preparedRun: options.preparedRun,
    tracker,
    runAbortController,
    runSignal,
  });
  await ClaimedJobSettlement.settleClaimedJobRun({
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
  const settlement: ClaimedJobSettlementContext = {
    claimedJob,
    jobStore: options.jobStore,
    logger: options.logger,
    finishRetryDelayMs:
      options.finishRetryDelayMs ?? FINISH_RETRY_BASE_DELAY_MS,
  };
  if (options.shutdownSignal.aborted) {
    await ClaimedJobSettlement.releaseClaimedJobForShutdown({
      ...settlement,
      state: claimedJob.state,
    });
    return;
  }
  const handler = options.handlerRegistry.get(claimedJob.job.jobType);
  if (!handler) {
    await ClaimedJobSettlement.finishClaimedJobAsFailed({
      ...settlement,
      errorCode: "unsupported_job_type",
    });
    return;
  }
  const initialState = structuredClone(claimedJob.state);
  const preparedRun = _prepareRun({ handler, claimedJob });
  if (!preparedRun) {
    await ClaimedJobSettlement.finishClaimedJobAsFailed({
      ...settlement,
      errorCode: "invalid_payload",
    });
    return;
  }
  await _executePreparedRun({
    runOptions: options,
    settlement,
    preparedRun,
    initialState,
  });
}
