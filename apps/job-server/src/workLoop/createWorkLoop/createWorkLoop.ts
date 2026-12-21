import { describeErrorForLog } from "@job-server/logging/describeErrorForLog";
import { retryJobStoreWrite } from "@job-server/workLoop/retryJobStoreWrite";
import { runClaimedJob } from "@job-server/workLoop/runClaimedJob/runClaimedJob";
import {
  FINISH_RETRY_BASE_DELAY_MS,
  HANDLER_INACTIVITY_TIMEOUT_MS,
  HEARTBEAT_INTERVAL_MS,
  IDLE_POLL_INTERVAL_MS,
  UNRESPONSIVE_HANDLER_GRACE_MS,
} from "@job-server/workLoop/workLoop.constants";
import type { BackgroundJob } from "$/models/jobs/BackgroundJob/BackgroundJob";
import type { JobHandlerRegistry } from "@job-server/jobHandlers/createJobHandlerRegistry/createJobHandlerRegistry";
import type {
  ClaimedJob,
  ClaimNextResult,
  JobStore,
} from "@job-server/jobStore/JobStore.types";
import type { JobServerLogger } from "@job-server/logging/JobServerLogger.types";

/**
 * Drains the background job queue one job at a time and polls while idle.
 * Returned by `createWorkLoop` for callers such as the job server entrypoint
 * and wake route to start, wake, and gracefully shut down job processing.
 */
export type WorkLoop = {
  /** Starts draining, recovering stalled jobs on the first claim. */
  start: () => void;
  /**
   * Accepts an external wake, suspends idle exit synchronously, and drains now
   * (or once more after the active drain ends). Returns false once shutdown
   * has started.
   */
  wake: () => boolean;
  /**
   * Stops claiming, aborts any running job, waits for settlement, and rejects
   * if settling a claimed job failed during shutdown.
   */
  shutdown: () => Promise<void>;
};

type WorkLoopOptions = {
  jobStore: JobStore;
  handlerRegistry: JobHandlerRegistry;
  logger: JobServerLogger;
  /** Called synchronously on an accepted external wake or a claimed job. */
  onBusy: () => void;
  /** Called whenever a drain ends with nothing left to claim. */
  onIdle: () => void;
  heartbeatIntervalMs?: number;
  idlePollIntervalMs?: number;
  inactivityTimeoutMs?: number;
  unresponsiveGraceMs?: number;
  finishRetryDelayMs?: number;
};

type DrainContext = WorkLoopOptions & {
  shutdownSignal: AbortSignal;
  heartbeatIntervalMs: number;
  idlePollIntervalMs: number;
  inactivityTimeoutMs: number;
  unresponsiveGraceMs: number;
  finishRetryDelayMs: number;
};

type WorkLoopState = {
  activeDrain: Promise<void> | undefined;
  isDraining: boolean;
  hasPendingWake: boolean;
  pollTimer: ReturnType<typeof setTimeout> | undefined;
  hasShutdownSettlementError: boolean;
  shutdownSettlementError: unknown;
};

type LoopRuntime = Readonly<{
  context: Readonly<DrainContext>;
  state: WorkLoopState;
}>;

function _recordShutdownError(
  options: LoopRuntime & Readonly<{ error: unknown }>,
): void {
  if (
    options.context.shutdownSignal.aborted &&
    !options.state.hasShutdownSettlementError
  ) {
    options.state.hasShutdownSettlementError = true;
    options.state.shutdownSettlementError = options.error;
  }
}

function _reportBusy(
  options: Readonly<{
    context: Readonly<DrainContext>;
    jobId?: BackgroundJob.Id;
  }>,
): void {
  try {
    options.context.onBusy();
  } catch (error) {
    options.context.logger.error(
      {
        ...(options.jobId === undefined ? {} : { jobId: options.jobId }),
        ...describeErrorForLog(error),
      },
      "Reporting the loop busy failed.",
    );
  }
}

async function _claimNextOrNothing(
  context: Readonly<DrainContext>,
): Promise<ClaimNextResult | undefined> {
  try {
    return await context.jobStore.claimNext({ signal: context.shutdownSignal });
  } catch (error) {
    if (!context.shutdownSignal.aborted) {
      context.logger.error(
        describeErrorForLog(error),
        "Claiming a job failed.",
      );
    }
    return undefined;
  }
}

async function _finishUnparseableClaim(
  options: LoopRuntime &
    Readonly<{
      claimResult: Extract<ClaimNextResult, { kind: "unparseable" }>;
    }>,
): Promise<void> {
  const { context, state, claimResult } = options;
  const { jobId, claimId, errorCode } = claimResult;
  _reportBusy({ context, jobId });
  context.logger.error(
    { jobId, errorCode },
    "Claimed job could not be parsed.",
  );
  try {
    await retryJobStoreWrite({
      jobId,
      operation: "finish",
      logger: context.logger,
      baseDelayMs: context.finishRetryDelayMs,
      write: (signal) => {
        return context.jobStore.finish({
          jobId,
          claimId,
          outcome: { status: "failed", errorCode },
          signal,
        });
      },
    });
  } catch (error) {
    context.logger.error(
      { jobId, claimErrorCode: errorCode, ...describeErrorForLog(error) },
      "Finishing an unparseable job failed.",
    );
    _recordShutdownError({ context, state, error });
  }
}

async function _runSingleClaimedJob(
  options: LoopRuntime & Readonly<{ claimedJob: ClaimedJob }>,
): Promise<void> {
  const { context, state, claimedJob } = options;
  const { job } = claimedJob;
  _reportBusy({ context, jobId: job.id });
  const startedAtMs = Date.now();
  context.logger.info(
    { jobId: job.id, jobType: job.jobType, attemptCount: job.attemptCount },
    "Claimed a job.",
  );
  try {
    await runClaimedJob({
      claimedJob,
      handlerRegistry: context.handlerRegistry,
      jobStore: context.jobStore,
      logger: context.logger,
      shutdownSignal: context.shutdownSignal,
      heartbeatIntervalMs: context.heartbeatIntervalMs,
      inactivityTimeoutMs: context.inactivityTimeoutMs,
      unresponsiveGraceMs: context.unresponsiveGraceMs,
      finishRetryDelayMs: context.finishRetryDelayMs,
    });
  } catch (error) {
    context.logger.error(
      { jobId: job.id, ...describeErrorForLog(error) },
      "Recording how the job ended failed.",
    );
    _recordShutdownError({ context, state, error });
  }
  context.logger.info(
    { jobId: job.id, durationMs: Date.now() - startedAtMs },
    "Done with a job.",
  );
}

/** Claims and runs jobs until a claim finds nothing or shutdown starts. */
async function _drainQueue(options: LoopRuntime): Promise<void> {
  if (options.context.shutdownSignal.aborted) {
    return;
  }
  const claimResult = await _claimNextOrNothing(options.context);
  if (!claimResult) {
    return;
  }
  if (claimResult.kind === "unparseable") {
    await _finishUnparseableClaim({ ...options, claimResult });
  } else {
    await _runSingleClaimedJob({
      ...options,
      claimedJob: claimResult.claimedJob,
    });
  }
  await _drainQueue(options);
}

function _clearPollTimer(state: WorkLoopState): void {
  clearTimeout(state.pollTimer);
  state.pollTimer = undefined;
}

function _finishDrain(options: LoopRuntime): void {
  const { context, state } = options;
  state.activeDrain = undefined;
  state.isDraining = false;
  if (context.shutdownSignal.aborted) {
    state.hasPendingWake = false;
    return;
  }
  if (state.hasPendingWake) {
    state.hasPendingWake = false;
    _startDrain(options);
    return;
  }
  try {
    context.onIdle();
  } catch (error) {
    context.logger.error(
      describeErrorForLog(error),
      "Reporting the loop idle failed.",
    );
  }
  // Guard against an onIdle callback that synchronously wakes or shuts down.
  if (!context.shutdownSignal.aborted && !state.isDraining) {
    state.pollTimer = setTimeout(() => {
      state.pollTimer = undefined;
      _startDrain(options);
    }, context.idlePollIntervalMs);
  }
}

function _startDrain(options: LoopRuntime): void {
  const { context, state } = options;
  if (context.shutdownSignal.aborted) {
    return;
  }
  if (state.isDraining) {
    state.hasPendingWake = true;
    return;
  }
  _clearPollTimer(state);
  const drainDone = Promise.withResolvers<void>();
  state.isDraining = true;
  state.activeDrain = drainDone.promise;
  void _drainQueue(options)
    .catch((error: unknown) => {
      context.logger.error(
        describeErrorForLog(error),
        "Draining the job queue failed unexpectedly.",
      );
      _recordShutdownError({ context, state, error });
    })
    .finally(() => {
      try {
        _finishDrain(options);
      } catch (error) {
        context.logger.error(
          describeErrorForLog(error),
          "Finishing a drain failed unexpectedly.",
        );
      } finally {
        drainDone.resolve();
      }
    })
    .catch(() => {
      // Terminal safety net so a detached drain never rejects unhandled.
    });
}

/**
 * Creates a work loop that runs background jobs one at a time, wakes on
 * demand, polls while idle, and releases any running job on shutdown. Every
 * rule about how a single job ends lives in `runClaimedJob`.
 *
 * Use it to process queued jobs, for example at server startup with `wake`
 * wired to an HTTP wake route.
 */
export function createWorkLoop(options: Readonly<WorkLoopOptions>): WorkLoop {
  const shutdownController = new AbortController();
  const context: DrainContext = {
    ...options,
    shutdownSignal: shutdownController.signal,
    heartbeatIntervalMs: options.heartbeatIntervalMs ?? HEARTBEAT_INTERVAL_MS,
    idlePollIntervalMs: options.idlePollIntervalMs ?? IDLE_POLL_INTERVAL_MS,
    inactivityTimeoutMs:
      options.inactivityTimeoutMs ?? HANDLER_INACTIVITY_TIMEOUT_MS,
    unresponsiveGraceMs:
      options.unresponsiveGraceMs ?? UNRESPONSIVE_HANDLER_GRACE_MS,
    finishRetryDelayMs:
      options.finishRetryDelayMs ?? FINISH_RETRY_BASE_DELAY_MS,
  };
  const state: WorkLoopState = {
    activeDrain: undefined,
    isDraining: false,
    hasPendingWake: false,
    pollTimer: undefined,
    hasShutdownSettlementError: false,
    shutdownSettlementError: undefined,
  };

  return {
    start: () => {
      _startDrain({ context, state });
    },
    wake: () => {
      if (context.shutdownSignal.aborted) {
        return false;
      }
      _reportBusy({ context });
      _startDrain({ context, state });
      return true;
    },
    shutdown: async () => {
      shutdownController.abort();
      state.hasPendingWake = false;
      _clearPollTimer(state);
      await state.activeDrain;
      if (state.hasShutdownSettlementError) {
        throw state.shutdownSettlementError;
      }
    },
  };
}
