import type { BackgroundJob } from "$/models/jobs/BackgroundJob/BackgroundJob";
import type { GeocodeDatasetStore } from "@job-server/jobHandlers/geocodeDataset/GeocodeDatasetJob.types";
import type { JobHandlerOutcome } from "@job-server/jobHandlers/JobHandler.types";

/**
 * One job taken from the queue, with its stored input, saved progress, and
 * private claim token. `claimId` stays internal to the job store and work
 * loop: never expose it to handlers, clients, or logs.
 */
export type ClaimedJob = {
  job: BackgroundJob.T;
  /** As stored. Null when the payload row is missing. */
  payload: unknown;
  /** As stored. `{}` until the handler saves state. */
  state: unknown;
  /** Private token fencing service writes to this claim. Never log it. */
  claimId: string;
};

/**
 * Error codes recorded when a claimed row cannot be parsed into a runnable
 * `ClaimedJob` but still carries a trusted `(jobId, claimId)` pair.
 */
export type UnparseableClaimErrorCode =
  | "unsupported_job_type"
  | "invalid_payload";

/**
 * Result of `JobStore.claimNext`: either a parsed job ready to run, or an
 * unparseable row with a trusted `(jobId, claimId)` pair that the work loop
 * fails immediately so it cannot stall the queue.
 */
export type ClaimNextResult =
  | { kind: "claimed"; claimedJob: ClaimedJob }
  | {
      kind: "unparseable";
      jobId: BackgroundJob.Id;
      claimId: string;
      errorCode: UnparseableClaimErrorCode;
    };

/** Parameters for `JobStore.heartbeat`, fenced by the active claim token. */
export type JobStoreHeartbeatParams = {
  jobId: BackgroundJob.Id;
  claimId: string;
  progressCurrent: number;
  progressTotal: number;
  signal?: AbortSignal;
};

/** Parameters for `JobStore.bindGeocodeRun`, scoped to one active claim. */
export type BindGeocodeRunOptions = {
  jobId: BackgroundJob.Id;
  claimId: string;
  signal: AbortSignal;
  onLost: () => void;
};

/**
 * Reads and writes background jobs for the work loop. The loop depends only
 * on this type, so tests run it against an in-memory store.
 */
export type JobStore = {
  /** Takes the next job, or answers undefined when there is none. */
  claimNext: (signal?: AbortSignal) => Promise<ClaimNextResult | undefined>;
  /**
   * Writes progress and a heartbeat. False once the claim is no longer live.
   */
  heartbeat: (params: Readonly<JobStoreHeartbeatParams>) => Promise<boolean>;
  /** Persists handler state while the claim is still live. */
  saveState: (
    params: Readonly<{
      jobId: BackgroundJob.Id;
      claimId: string;
      state: unknown;
      signal?: AbortSignal;
    }>,
  ) => Promise<void>;
  /** Finishes a running job. Does nothing once the claim is no longer live. */
  finish: (
    params: Readonly<{
      jobId: BackgroundJob.Id;
      claimId: string;
      outcome: JobHandlerOutcome;
      signal?: AbortSignal;
    }>,
  ) => Promise<void>;
  /** Puts a running job back in the queue without counting the attempt. */
  release: (
    params: Readonly<{
      jobId: BackgroundJob.Id;
      claimId: string;
      state: unknown;
      signal?: AbortSignal;
    }>,
  ) => Promise<void>;
  /**
   * Creates a claim-scoped geocoding store bound to one active job run.
   * Present on live Supabase stores and injectable on fake stores in tests.
   */
  bindGeocodeRun?: (
    options: Readonly<BindGeocodeRunOptions>,
  ) => GeocodeDatasetStore;
};
