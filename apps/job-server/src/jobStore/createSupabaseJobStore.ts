import { parseClaimedJobRows } from "@job-server/jobStore/parseClaimedJobRows/parseClaimedJobRows";
import type { BackgroundJob } from "$/models/jobs/BackgroundJob/BackgroundJob";
import type { Database, Json } from "$/types/database.types";
import type { JobHandlerOutcome } from "@job-server/jobHandlers/JobHandler.types";
import type { ClaimedJob, JobStore } from "@job-server/jobStore/JobStore.types";
import type { JobServerSupabaseClient } from "@job-server/supabase/createJobServerSupabaseClient";

type FinishArgs =
  Database["public"]["Functions"]["background_jobs__finish"]["Args"];

/**
 * Throws when a call failed. The error carries the Postgres or PostgREST code
 * and a fixed message. The original message and details are dropped, since
 * they can echo stored values.
 */
function _throwIfError(
  options: Readonly<{
    error: Readonly<{ code?: string }> | null;
    operation: string;
  }>,
): void {
  if (options.error !== null) {
    throw Object.assign(new Error(`${options.operation} failed.`), {
      code: options.error.code?.trim() || "unknown",
    });
  }
}

function _buildFinishArgs(
  options: Readonly<{ jobId: BackgroundJob.Id; outcome: JobHandlerOutcome }>,
): FinishArgs {
  const { jobId, outcome } = options;
  switch (outcome.status) {
    case "succeeded":
      return {
        p_job_id: jobId,
        p_status: "succeeded",
        p_result: outcome.result as Json,
      };
    case "failed":
      return {
        p_job_id: jobId,
        p_status: "failed",
        p_error_code: outcome.errorCode,
        ...(outcome.result ? { p_result: outcome.result as Json } : {}),
      };
    case "cancelled":
      return { p_job_id: jobId, p_status: "cancelled" };
    default: {
      void (outcome satisfies never);
      throw Object.assign(
        new Error("Finishing a job received an unexpected outcome."),
        { code: "invalid_outcome" },
      );
    }
  }
}

async function _claimNext(
  supabaseAdminClient: JobServerSupabaseClient,
): Promise<ClaimedJob | undefined> {
  const { data, error } = await supabaseAdminClient.rpc(
    "background_jobs__claim_next",
  );
  _throwIfError({ error, operation: "Claiming a job" });
  return parseClaimedJobRows(data);
}

async function _heartbeat(
  options: Readonly<{
    supabaseAdminClient: JobServerSupabaseClient;
    jobId: BackgroundJob.Id;
    progressCurrent: number;
    progressTotal: number;
  }>,
): Promise<boolean> {
  const { data, error } = await options.supabaseAdminClient.rpc(
    "background_jobs__heartbeat",
    {
      p_job_id: options.jobId,
      p_progress_current: options.progressCurrent,
      p_progress_total: options.progressTotal,
    },
  );
  _throwIfError({ error, operation: "Writing a heartbeat" });
  if (typeof data !== "boolean") {
    throw Object.assign(
      new Error("Writing a heartbeat returned an unexpected response."),
      { code: "invalid_response" },
    );
  }
  return data;
}

async function _saveState(
  options: Readonly<{
    supabaseAdminClient: JobServerSupabaseClient;
    jobId: BackgroundJob.Id;
    state: unknown;
  }>,
): Promise<void> {
  const { error } = await options.supabaseAdminClient.rpc(
    "background_jobs__save_state",
    { p_job_id: options.jobId, p_state: options.state as Json },
  );
  _throwIfError({ error, operation: "Saving job state" });
}

async function _finish(
  options: Readonly<{
    supabaseAdminClient: JobServerSupabaseClient;
    jobId: BackgroundJob.Id;
    outcome: JobHandlerOutcome;
  }>,
): Promise<void> {
  const { error } = await options.supabaseAdminClient.rpc(
    "background_jobs__finish",
    _buildFinishArgs({ jobId: options.jobId, outcome: options.outcome }),
  );
  _throwIfError({ error, operation: "Finishing a job" });
}

async function _release(
  options: Readonly<{
    supabaseAdminClient: JobServerSupabaseClient;
    jobId: BackgroundJob.Id;
    state: unknown;
  }>,
): Promise<void> {
  const { error } = await options.supabaseAdminClient.rpc(
    "background_jobs__release",
    { p_job_id: options.jobId, p_state: options.state as Json },
  );
  _throwIfError({ error, operation: "Releasing a job" });
}

/**
 * Creates a `JobStore` backed by the service-role `background_jobs__*`
 * database functions. Used at server startup to give `createWorkLoop` live
 * queue persistence.
 */
export function createSupabaseJobStore(
  supabaseAdminClient: JobServerSupabaseClient,
): JobStore {
  return {
    claimNext: () => {
      return _claimNext(supabaseAdminClient);
    },
    heartbeat: (params) => {
      return _heartbeat({ supabaseAdminClient, ...params });
    },
    saveState: (params) => {
      return _saveState({ supabaseAdminClient, ...params });
    },
    finish: (params) => {
      return _finish({ supabaseAdminClient, ...params });
    },
    release: (params) => {
      return _release({ supabaseAdminClient, ...params });
    },
  };
}
