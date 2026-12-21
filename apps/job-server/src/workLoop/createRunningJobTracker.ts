import { describeErrorForLog } from "@job-server/logging/describeErrorForLog";
import type { JobStore } from "@job-server/jobStore/JobStore.types";
import type { JobServerLogger } from "@job-server/logging/JobServerLogger.types";
import type { BackgroundJob } from "$/models/jobs/BackgroundJob/BackgroundJob";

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
  /** Stops the heartbeat interval. */
  stop: () => void;
};

type RunningJobTrackerOptions = {
  jobStore: JobStore;
  jobId: BackgroundJob.Id;
  initialState: unknown;
  initialProgress: Readonly<JobProgress>;
  heartbeatIntervalMs: number;
  logger: JobServerLogger;
};

async function _writeHeartbeat(
  options: Readonly<{
    jobStore: JobStore;
    jobId: BackgroundJob.Id;
    progress: Readonly<JobProgress>;
    logger: JobServerLogger;
  }>,
): Promise<boolean> {
  try {
    return await options.jobStore.heartbeat({
      jobId: options.jobId,
      progressCurrent: options.progress.current,
      progressTotal: options.progress.total,
    });
  } catch (error) {
    options.logger.warn(
      { jobId: options.jobId, ...describeErrorForLog(error) },
      "A heartbeat failed. The job keeps running.",
    );
    return true;
  }
}

/**
 * Starts periodic heartbeats for one claimed job and tracks its latest
 * progress, saved state, and cancellation flag. Called by `runClaimedJob`
 * while a handler runs. Call `stop` once the handler finishes or throws.
 */
export function createRunningJobTracker(
  options: Readonly<RunningJobTrackerOptions>,
): RunningJobTracker {
  const { jobStore, jobId, logger } = options;
  let latestState = options.initialState;
  let latestProgress = { ...options.initialProgress };
  let isJobCancelled = false;

  const sendHeartbeat = async () => {
    const isStillRunning = await _writeHeartbeat({
      jobStore,
      jobId,
      progress: latestProgress,
      logger,
    });
    isJobCancelled = isJobCancelled || !isStillRunning;
    return !isJobCancelled;
  };
  const heartbeatTimer = setInterval(() => {
    void sendHeartbeat();
  }, options.heartbeatIntervalMs);

  return {
    reportProgress: async (progress) => {
      latestProgress = { current: progress.current, total: progress.total };
      return await sendHeartbeat();
    },
    saveState: async (state) => {
      await jobStore.saveState({ jobId, state });
      latestState = state;
    },
    getLatestState: () => {
      return latestState;
    },
    isCancelled: () => {
      return isJobCancelled;
    },
    stop: () => {
      clearInterval(heartbeatTimer);
    },
  };
}
