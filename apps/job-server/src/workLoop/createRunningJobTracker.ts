import { describeErrorForLog } from "@job-server/logging/describeErrorForLog";
import type { BackgroundJob } from "$/models/jobs/BackgroundJob/BackgroundJob";
import type { JobStore } from "@job-server/jobStore/JobStore.types";
import type { JobServerLogger } from "@job-server/logging/JobServerLogger.types";

type JobProgress = { current: number; total: number };

/**
 * Heartbeats, progress, saved state, and the cancel flag of one running job.
 * Created by `createRunningJobTracker` for `runClaimedJob` to pass into a
 * handler context and inspect when settling the run.
 */
export type RunningJobTracker = {
  /** Records progress and writes a heartbeat. False once cancelled. */
  reportProgress: (progress: Readonly<JobProgress>) => Promise<boolean>;
  /** Persists handler state and remembers it for shutdown release. */
  saveState: (state: unknown) => Promise<void>;
  /** The last state saved, or the state the job was claimed with. */
  getLatestState: () => unknown;
  /** True once any heartbeat answered that the job stopped running. */
  isCancelled: () => boolean;
  /** Stops heartbeats and waits for any in-flight one unless shutting down. */
  stop: () => Promise<void>;
};

type RunningJobTrackerOptions = {
  jobStore: JobStore;
  jobId: BackgroundJob.Id;
  claimId: string;
  initialState: unknown;
  initialProgress: Readonly<JobProgress>;
  heartbeatIntervalMs: number;
  logger: JobServerLogger;
  shutdownSignal: AbortSignal;
};

type TrackerState = {
  latestState: unknown;
  latestProgress: JobProgress;
  isJobCancelled: boolean;
  isStopped: boolean;
  inFlightHeartbeat: Promise<boolean> | undefined;
  heartbeatTimer: ReturnType<typeof setInterval> | undefined;
};

async function _writeHeartbeat(
  options: Readonly<{
    trackerOptions: Readonly<RunningJobTrackerOptions>;
    state: Readonly<TrackerState>;
  }>,
): Promise<boolean> {
  const { jobStore, jobId, claimId, logger } = options.trackerOptions;
  try {
    return await jobStore.heartbeat({
      jobId,
      claimId,
      progressCurrent: options.state.latestProgress.current,
      progressTotal: options.state.latestProgress.total,
    });
  } catch (error) {
    if (!options.state.isStopped) {
      logger.warn(
        { jobId, ...describeErrorForLog(error) },
        "A heartbeat failed. The job keeps running.",
      );
    }
    return true;
  }
}

function _startHeartbeat(
  options: Readonly<{
    trackerOptions: Readonly<RunningJobTrackerOptions>;
    state: TrackerState;
  }>,
): Promise<boolean> {
  const { state } = options;
  const heartbeatPromise = _writeHeartbeat(options).then((isStillRunning) => {
    if (!isStillRunning) {
      state.isJobCancelled = true;
      clearInterval(state.heartbeatTimer);
    }
    if (state.inFlightHeartbeat === heartbeatPromise) {
      state.inFlightHeartbeat = undefined;
    }
    return !state.isJobCancelled;
  });
  state.inFlightHeartbeat = heartbeatPromise;
  return heartbeatPromise;
}

async function _sendLatestHeartbeatWhenIdle(
  options: Readonly<{
    trackerOptions: Readonly<RunningJobTrackerOptions>;
    state: TrackerState;
  }>,
): Promise<boolean> {
  const { state } = options;
  if (state.isStopped || state.isJobCancelled) {
    return false;
  }
  if (state.inFlightHeartbeat !== undefined) {
    await state.inFlightHeartbeat;
    return await _sendLatestHeartbeatWhenIdle(options);
  }
  return await _startHeartbeat(options);
}

function _waitForHeartbeatOrAbort(
  options: Readonly<{
    heartbeatPromise: Promise<boolean>;
    shutdownSignal: AbortSignal;
  }>,
): Promise<void> {
  if (options.shutdownSignal.aborted) {
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    const onAbort = () => {
      resolve();
    };
    options.shutdownSignal.addEventListener("abort", onAbort, { once: true });
    void options.heartbeatPromise.then(() => {
      options.shutdownSignal.removeEventListener("abort", onAbort);
      resolve();
    });
  });
}

function _reportProgress(
  options: Readonly<{
    trackerOptions: Readonly<RunningJobTrackerOptions>;
    state: TrackerState;
    progress: Readonly<JobProgress>;
  }>,
): Promise<boolean> {
  const { state } = options;
  if (state.isStopped || state.isJobCancelled) {
    return Promise.resolve(false);
  }
  state.latestProgress = {
    current: options.progress.current,
    total: options.progress.total,
  };
  return _sendLatestHeartbeatWhenIdle({
    trackerOptions: options.trackerOptions,
    state,
  });
}

async function _saveState(
  options: Readonly<{
    trackerOptions: Readonly<RunningJobTrackerOptions>;
    state: TrackerState;
    nextState: unknown;
  }>,
): Promise<void> {
  if (options.state.isStopped) {
    return;
  }
  const stateSnapshot = structuredClone(options.nextState);
  await options.trackerOptions.jobStore.saveState({
    jobId: options.trackerOptions.jobId,
    claimId: options.trackerOptions.claimId,
    state: stateSnapshot,
  });
  // Keep the last confirmed snapshot so shutdown release sends the latest
  // state known to be persisted, without aliasing in-place mutations.
  options.state.latestState = stateSnapshot;
}

async function _stopTracker(
  options: Readonly<{
    trackerOptions: Readonly<RunningJobTrackerOptions>;
    state: TrackerState;
  }>,
): Promise<void> {
  options.state.isStopped = true;
  clearInterval(options.state.heartbeatTimer);
  const pending = options.state.inFlightHeartbeat;
  if (pending !== undefined) {
    await _waitForHeartbeatOrAbort({
      heartbeatPromise: pending,
      shutdownSignal: options.trackerOptions.shutdownSignal,
    });
  }
}

/**
 * Starts periodic heartbeats for one claimed job and tracks its latest
 * progress, saved state, and cancellation flag. Called by `runClaimedJob`
 * while a handler runs. Await `stop` once the handler finishes or throws.
 */
export function createRunningJobTracker(
  options: Readonly<RunningJobTrackerOptions>,
): RunningJobTracker {
  const state: TrackerState = {
    latestState: structuredClone(options.initialState),
    latestProgress: { ...options.initialProgress },
    isJobCancelled: false,
    isStopped: false,
    inFlightHeartbeat: undefined,
    heartbeatTimer: undefined,
  };
  state.heartbeatTimer = setInterval(() => {
    if (
      state.isStopped ||
      state.isJobCancelled ||
      state.inFlightHeartbeat !== undefined
    ) {
      return;
    }
    void _startHeartbeat({ trackerOptions: options, state });
  }, options.heartbeatIntervalMs);

  return {
    reportProgress: (progress) => {
      return _reportProgress({ trackerOptions: options, state, progress });
    },
    saveState: async (nextState) => {
      await _saveState({ trackerOptions: options, state, nextState });
    },
    getLatestState: () => {
      return structuredClone(state.latestState);
    },
    isCancelled: () => {
      return state.isJobCancelled;
    },
    stop: async () => {
      await _stopTracker({ trackerOptions: options, state });
    },
  };
}
