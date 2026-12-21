import type { JobServerLogger } from "@job-server/logging/JobServerLogger.types";
import type { JobServerEnv } from "@job-server/readJobServerEnv/readJobServerEnv";
import type { JobServerSupabaseClient } from "@job-server/supabase/createJobServerSupabaseClient";
import type { BackgroundJob } from "$/models/jobs/BackgroundJob/BackgroundJob";

/** How a handler's run ended. The work loop finishes the job with it. */
export type JobHandlerOutcome =
  | { status: "succeeded"; result: Record<string, unknown> }
  | { status: "failed"; errorCode: string; result?: Record<string, unknown> }
  | { status: "cancelled" };

/** What a handler's `run` receives. */
export type JobHandlerContext<Payload, State> = {
  job: BackgroundJob.T;
  payload: Payload;
  state: State;
  /** Writes progress and a heartbeat. False means the job was cancelled. */
  reportProgress: (progress: {
    current: number;
    total: number;
  }) => Promise<boolean>;
  saveState: (state: State) => Promise<void>;
  /** Aborted when the server is shutting down. */
  shutdownSignal: AbortSignal;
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

/** What the server gives every handler factory at startup. */
export type JobHandlerDependencies = Readonly<{
  env: JobServerEnv;
  supabaseAdminClient: JobServerSupabaseClient;
  logger: JobServerLogger;
}>;

/** Builds one job type's handler. Listed in `JOB_HANDLER_FACTORIES`. */
export type JobHandlerFactory = (
  dependencies: JobHandlerDependencies,
) => RegisteredJobHandler;
