import type { BackgroundJob } from "$/models/jobs/BackgroundJob/BackgroundJob";
import type { GeocodeDatasetStore } from "@job-server/jobHandlers/geocodeDataset/GeocodeDatasetJob.types";
import type { JobServerLogger } from "@job-server/logging/JobServerLogger.types";
import type { JobServerEnv } from "@job-server/readJobServerEnv/readJobServerEnv";
import type { JobServerSupabaseClient } from "@job-server/supabase/createJobServerSupabaseClient";

/** How a handler's run ended. The work loop finishes the job with it. */
export type JobHandlerOutcome =
  | { status: "succeeded"; result: BackgroundJob.Result }
  | { status: "failed"; errorCode: string; result?: BackgroundJob.Result }
  | { status: "cancelled" };

/** What a handler's `run` receives. */
export type JobHandlerContext<Payload, State> = {
  job: BackgroundJob.T;
  payload: Payload;
  state: State;
  /**
   * Writes progress and a heartbeat, resetting the run's inactivity timer on
   * success. Stop on false: the job ended, was cancelled, lost its claim,
   * timed out for inactivity, or the server is shutting down.
   */
  reportProgress: (progress: {
    current: number;
    total: number;
  }) => Promise<boolean>;
  /**
   * Serializes checkpoint persistence in call order and resets the run's
   * inactivity timer on success.
   */
  saveState: (state: State) => Promise<void>;
  /**
   * Aborted on server shutdown, cancellation, lost claim ownership, or
   * prolonged handler inactivity.
   */
  shutdownSignal: AbortSignal;
  /**
   * Claim-scoped geocoding store bound by the work loop for `geocode_dataset`
   * runs. Absent for other job types or when a test store omits binding.
   */
  geocodeStore?: GeocodeDatasetStore;
};

/** Runs one job type. */
export type JobHandler<Payload, State> = {
  jobType: BackgroundJob.T["jobType"];
  parsePayload: (raw: unknown) => Payload;
  parseState: (raw: unknown) => State;
  run: (
    context: JobHandlerContext<Payload, State>,
  ) => Promise<JobHandlerOutcome>;
};

/** The parts of a handler's context the work loop supplies. */
export type JobRunContext = Omit<
  JobHandlerContext<unknown, unknown>,
  "payload" | "state"
>;

/** A handler bound to one job's parsed payload and state. */
export type PreparedJobRun = (
  context: JobRunContext,
) => Promise<JobHandlerOutcome>;

/**
 * A handler with its payload and state types hidden, so handlers of every
 * job type share one list. Build one with `registerJobHandler`.
 */
export type RegisteredJobHandler = {
  jobType: BackgroundJob.JobType;
  /** Parses the stored payload and state. Throws when either is invalid. */
  prepare: (
    stored: Readonly<{ payload: unknown; state: unknown }>,
  ) => PreparedJobRun;
};

/** Builds one job type's handler. Listed in `JOB_HANDLER_FACTORIES`. */
export type JobHandlerFactory = (
  dependencies: Readonly<{
    env: JobServerEnv;
    supabaseAdminClient: JobServerSupabaseClient;
    logger: JobServerLogger;
  }>,
) => RegisteredJobHandler;
