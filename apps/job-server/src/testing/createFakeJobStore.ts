import type { BackgroundJob } from "$/models/jobs/BackgroundJob/BackgroundJob";
import type { JobHandlerOutcome } from "@job-server/jobHandlers/JobHandler.types";
import type {
  ClaimedJob,
  ClaimNextResult,
  JobStore,
} from "@job-server/jobStore/JobStore.types";

type JobStateWrite = {
  jobId: BackgroundJob.Id;
  claimId: string;
  state: unknown;
};

/**
 * Queue item accepted by `FakeJobStore`: a runnable job or raw claim result.
 */
export type FakeJobStoreQueueEntry = ClaimedJob | ClaimNextResult;

/** An in-memory `JobStore` that records every write, for tests. */
export type FakeJobStore = JobStore & {
  /** Claims the store returns next, oldest first. Tests may push more. */
  queue: FakeJobStoreQueueEntry[];
  /** What a heartbeat answers. Set to false to simulate a cancel or loss. */
  isJobStillRunning: boolean;
  heartbeats: Array<{
    jobId: BackgroundJob.Id;
    claimId: string;
    progressCurrent: number;
    progressTotal: number;
  }>;
  savedStates: JobStateWrite[];
  finishedJobs: Array<{
    jobId: BackgroundJob.Id;
    claimId: string;
    outcome: JobHandlerOutcome;
  }>;
  releasedJobs: JobStateWrite[];
};

function _toClaimNextResult(
  queueEntry: FakeJobStoreQueueEntry | undefined,
): ClaimNextResult | undefined {
  if (queueEntry === undefined) {
    return undefined;
  }
  return "kind" in queueEntry
    ? queueEntry
    : { kind: "claimed", claimedJob: queueEntry };
}

/** Creates an in-memory job store whose queue starts with `entries`. */
export function createFakeJobStore(
  entries: readonly FakeJobStoreQueueEntry[] = [],
): FakeJobStore {
  const store: FakeJobStore = {
    queue: [...entries],
    isJobStillRunning: true,
    heartbeats: [],
    savedStates: [],
    finishedJobs: [],
    releasedJobs: [],
    claimNext: async () => {
      return _toClaimNextResult(store.queue.shift());
    },
    heartbeat: async ({ jobId, claimId, progressCurrent, progressTotal }) => {
      store.heartbeats.push({ jobId, claimId, progressCurrent, progressTotal });
      return store.isJobStillRunning;
    },
    saveState: async ({ jobId, claimId, state }) => {
      store.savedStates.push({ jobId, claimId, state });
    },
    finish: async ({ jobId, claimId, outcome }) => {
      store.finishedJobs.push({ jobId, claimId, outcome });
    },
    release: async ({ jobId, claimId, state }) => {
      store.releasedJobs.push({ jobId, claimId, state });
    },
  };
  return store;
}
