import type { BackgroundJob } from "$/models/jobs/BackgroundJob/BackgroundJob";
import type { JobHandlerOutcome } from "@job-server/jobHandlers/JobHandler.types";
import type { ClaimedJob, JobStore } from "@job-server/jobStore/JobStore.types";

type JobStateWrite = { jobId: BackgroundJob.Id; state: unknown };

/** An in-memory `JobStore` that records every write, for tests. */
export type FakeJobStore = JobStore & {
  /** Jobs the next claims return, oldest first. Tests may push more. */
  queue: ClaimedJob[];
  /** What a heartbeat answers. Set to false to simulate a cancel. */
  isJobStillRunning: boolean;
  heartbeats: Array<{
    jobId: BackgroundJob.Id;
    progressCurrent: number;
    progressTotal: number;
  }>;
  savedStates: JobStateWrite[];
  finishedJobs: Array<{ jobId: BackgroundJob.Id; outcome: JobHandlerOutcome }>;
  releasedJobs: JobStateWrite[];
};

/** Creates an in-memory job store whose queue starts with `claimedJobs`. */
export function createFakeJobStore(
  claimedJobs: readonly ClaimedJob[] = [],
): FakeJobStore {
  const store: FakeJobStore = {
    queue: [...claimedJobs],
    isJobStillRunning: true,
    heartbeats: [],
    savedStates: [],
    finishedJobs: [],
    releasedJobs: [],
    claimNext: async () => {
      return store.queue.shift();
    },
    heartbeat: async (params) => {
      store.heartbeats.push({ ...params });
      return store.isJobStillRunning;
    },
    saveState: async (params) => {
      store.savedStates.push({ ...params });
    },
    finish: async (params) => {
      store.finishedJobs.push({ ...params });
    },
    release: async (params) => {
      store.releasedJobs.push({ ...params });
    },
  };
  return store;
}
