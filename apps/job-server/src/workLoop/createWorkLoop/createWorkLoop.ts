import { describeErrorForLog } from "@job-server/logging/describeErrorForLog";
import { runClaimedJob } from "@job-server/workLoop/runClaimedJob/runClaimedJob";
import {
  HEARTBEAT_INTERVAL_MS,
  IDLE_POLL_INTERVAL_MS,
} from "@job-server/workLoop/workLoop.constants";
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
  /** Drains now, or once more after the current drain ends. */
  wake: () => void;
  /** Stops claiming, signals the running job to stop, and waits for it. */
  shutdown: () => Promise<void>;
};

type WorkLoopOptions = {
  jobStore: JobStore;
  handlerRegistry: JobHandlerRegistry;
  logger: JobServerLogger;
  /** Called when a job is claimed. */
  onBusy: () => void;
  /** Called whenever a drain ends with nothing left to claim. */
  onIdle: () => void;
  heartbeatIntervalMs?: number;
  idlePollIntervalMs?: number;
};

type DrainContext = WorkLoopOptions & {
  shutdownSignal: AbortSignal;
  heartbeatIntervalMs: number;
  idlePollIntervalMs: number;
};

type WorkLoopState = {
  activeDrain: Promise<void> | undefined;
  isDraining: boolean;
  hasPendingWake: boolean;
  pollTimer: ReturnType<typeof setTimeout> | undefined;
};

async function _claimNextOrNothing(
  context: Readonly<DrainContext>,
): Promise<ClaimNextResult | undefined> {
  try {
    return await context.jobStore.claimNext();
  } catch (error) {
    context.logger.error(describeErrorForLog(error), "Claiming a job failed.");
    return undefined;
  }
}

async function _finishUnparseableClaim(
  options: Readonly<{
    context: Readonly<DrainContext>;
    claimResult: Extract<ClaimNextResult, { kind: "unparseable" }>;
  }>,
): Promise<void> {
  const { context, claimResult } = options;
  const { jobId, claimId, errorCode } = claimResult;
  context.logger.error(
    { jobId, errorCode },
    "Claimed job could not be parsed.",
  );
  try {
    await context.jobStore.finish({
      jobId,
      claimId,
      outcome: { status: "failed", errorCode },
      signal: context.shutdownSignal,
    });
  } catch (error) {
    context.logger.error(
      { jobId, errorCode, ...describeErrorForLog(error) },
      "Finishing an unparseable job failed.",
    );
  }
}

async function _runSingleClaimedJob(
  options: Readonly<{
    context: Readonly<DrainContext>;
    claimedJob: ClaimedJob;
  }>,
): Promise<void> {
  const { context, claimedJob } = options;
  const { job } = claimedJob;
  try {
    context.onBusy();
  } catch (error) {
    context.logger.error(
      { jobId: job.id, ...describeErrorForLog(error) },
      "Reporting the loop busy failed.",
    );
  }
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
    });
  } catch (error) {
    context.logger.error(
      { jobId: job.id, ...describeErrorForLog(error) },
      "Recording how the job ended failed.",
    );
  }
  context.logger.info(
    { jobId: job.id, durationMs: Date.now() - startedAtMs },
    "Done with a job.",
  );
}

/** Claims and runs jobs until a claim finds nothing or shutdown starts. */
async function _drainQueue(context: Readonly<DrainContext>): Promise<void> {
  while (!context.shutdownSignal.aborted) {
    const claimResult = await _claimNextOrNothing(context);
    if (!claimResult) {
      return;
    }
    if (claimResult.kind === "unparseable") {
      await _finishUnparseableClaim({ context, claimResult });
      continue;
    }
    await _runSingleClaimedJob({
      context,
      claimedJob: claimResult.claimedJob,
    });
  }
}

function _clearPollTimer(state: WorkLoopState): void {
  clearTimeout(state.pollTimer);
  state.pollTimer = undefined;
}

function _finishDrain(
  options: Readonly<{ context: Readonly<DrainContext>; state: WorkLoopState }>,
): void {
  const { context, state } = options;
  state.activeDrain = undefined;
  state.isDraining = false;
  if (context.shutdownSignal.aborted) {
    state.hasPendingWake = false;
    return;
  }
  if (state.hasPendingWake) {
    state.hasPendingWake = false;
    _wakeLoop(options);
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
      _wakeLoop(options);
    }, context.idlePollIntervalMs);
  }
}

function _wakeLoop(
  options: Readonly<{ context: Readonly<DrainContext>; state: WorkLoopState }>,
): void {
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
  void _drainQueue(context)
    .catch((error: unknown) => {
      context.logger.error(
        describeErrorForLog(error),
        "Draining the job queue failed unexpectedly.",
      );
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
  };
  const state: WorkLoopState = {
    activeDrain: undefined,
    isDraining: false,
    hasPendingWake: false,
    pollTimer: undefined,
  };
  const wake = () => {
    _wakeLoop({ context, state });
  };

  return {
    start: wake,
    wake,
    shutdown: async () => {
      shutdownController.abort();
      state.hasPendingWake = false;
      _clearPollTimer(state);
      await state.activeDrain;
    },
  };
}
