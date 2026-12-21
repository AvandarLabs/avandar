import type { BackgroundJob } from "$/models/jobs/BackgroundJob/BackgroundJob";
import type { JobHandlerOutcome } from "@job-server/jobHandlers/JobHandler.types";

/** One job taken from the queue, with its stored input and saved progress. */
export type ClaimedJob = {
  job: BackgroundJob.T;
  /** As stored. Null when the payload row is missing. */
  payload: unknown;
  /** As stored. `{}` until the handler saves state. */
  state: unknown;
};

/**
 * Reads and writes background jobs for the work loop. The loop depends only
 * on this type, so tests run it against an in-memory store.
 */
export type JobStore = {
  /** Takes the next job, or answers undefined when there is none. */
  claimNext: () => Promise<ClaimedJob | undefined>;
  /** Writes progress and a heartbeat. False once the job stopped running. */
  heartbeat: (
    params: Readonly<{
      jobId: BackgroundJob.Id;
      progressCurrent: number;
      progressTotal: number;
    }>,
  ) => Promise<boolean>;
  saveState: (
    params: Readonly<{ jobId: BackgroundJob.Id; state: unknown }>,
  ) => Promise<void>;
  /** Finishes a running job. Does nothing once it stopped running. */
  finish: (
    params: Readonly<{ jobId: BackgroundJob.Id; outcome: JobHandlerOutcome }>,
  ) => Promise<void>;
  /** Puts a running job back in the queue without counting the attempt. */
  release: (
    params: Readonly<{ jobId: BackgroundJob.Id; state: unknown }>,
  ) => Promise<void>;
};
