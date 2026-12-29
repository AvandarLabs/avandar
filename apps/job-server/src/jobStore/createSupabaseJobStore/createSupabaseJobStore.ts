import { matchLiteral } from "@avandar/utils";
import { createSupabaseGeocodeDatasetStore } from "@job-server/jobStore/createSupabaseJobStore/createSupabaseGeocodeDatasetStore";
import { executeJobStoreRpc } from "@job-server/jobStore/createSupabaseJobStore/executeJobStoreRpc";
import { parseClaimedJobRows } from "@job-server/jobStore/parseClaimedJobRows/parseClaimedJobRows";
import type { BackgroundJob } from "$/models/jobs/BackgroundJob/BackgroundJob";
import type { Database, Json } from "$/types/database.types";
import type { JobHandlerOutcome } from "@job-server/jobHandlers/JobHandler.types";
import type { JobStoreRpcResponse } from "@job-server/jobStore/createSupabaseJobStore/executeJobStoreRpc";
import type {
  ClaimNextResult,
  JobStore,
  JobStoreHeartbeatParams,
} from "@job-server/jobStore/JobStore.types";

/**
 * Default per-RPC timeout for job store calls. Shorter than the 15-second
 * heartbeat interval and compatible with the 25-second shutdown exit budget.
 */
export const JOB_STORE_RPC_TIMEOUT_MS = 10_000;

/**
 * Default per-RPC timeout for `claimNext` calls. Shorter than
 * `JOB_STORE_RPC_TIMEOUT_MS` so an in-flight claim settles with margin for
 * shutdown release retries inside the 25-second forced-exit budget.
 */
export const JOB_STORE_CLAIM_TIMEOUT_MS = 5_000;

type BackgroundJobFunctions = Database["public"]["Functions"];
type FinishArgs = BackgroundJobFunctions["background_jobs__finish"]["Args"];

type AbortableRpcRequest = PromiseLike<JobStoreRpcResponse> & {
  abortSignal: (signal: AbortSignal) => PromiseLike<JobStoreRpcResponse>;
};

/**
 * Minimal Supabase RPC surface `createSupabaseJobStore` calls. Satisfied by
 * `JobServerSupabaseClient` in production and by lightweight fakes in tests.
 */
export type JobStoreRpcClient = {
  rpc: {
    (fn: "background_jobs__claim_next"): AbortableRpcRequest;
    (
      fn: "background_jobs__heartbeat",
      args: BackgroundJobFunctions["background_jobs__heartbeat"]["Args"],
    ): AbortableRpcRequest;
    (
      fn: "background_jobs__save_state",
      args: BackgroundJobFunctions["background_jobs__save_state"]["Args"],
    ): AbortableRpcRequest;
    (
      fn: "background_jobs__finish",
      args: BackgroundJobFunctions["background_jobs__finish"]["Args"],
    ): AbortableRpcRequest;
    (
      fn: "background_jobs__release",
      args: BackgroundJobFunctions["background_jobs__release"]["Args"],
    ): AbortableRpcRequest;
    (
      fn: "geocoding_submissions__inspect",
      args: BackgroundJobFunctions["geocoding_submissions__inspect"]["Args"],
    ): AbortableRpcRequest;
    (
      fn: "geocoding_submissions__reserve",
      args: BackgroundJobFunctions["geocoding_submissions__reserve"]["Args"],
    ): AbortableRpcRequest;
    (
      fn: "geocoding_submissions__authorize",
      args: BackgroundJobFunctions["geocoding_submissions__authorize"]["Args"],
    ): AbortableRpcRequest;
    (
      fn: "geocoding_submissions__settle",
      args: BackgroundJobFunctions["geocoding_submissions__settle"]["Args"],
    ): AbortableRpcRequest;
    (
      fn: "geocoding_submissions__claim_read_retry",
      args: BackgroundJobFunctions["geocoding_submissions__claim_read_retry"]["Args"],
    ): AbortableRpcRequest;
    (
      fn: "geocoding_submissions__reconcile",
      args: BackgroundJobFunctions["geocoding_submissions__reconcile"]["Args"],
    ): AbortableRpcRequest;
    (
      fn: "datasets__geocoded_addresses__upsert_provider_results",
      args: BackgroundJobFunctions["datasets__geocoded_addresses__upsert_provider_results"]["Args"],
    ): AbortableRpcRequest;
  };
};

type RpcContext = {
  supabaseAdminClient: JobStoreRpcClient;
  rpcTimeoutMs: number;
};

type HeartbeatOptions = RpcContext & JobStoreHeartbeatParams;

type StateWriteOptions = RpcContext & {
  jobId: BackgroundJob.Id;
  claimId: string;
  state: unknown;
  signal?: AbortSignal;
};

type FinishOptions = RpcContext & {
  jobId: BackgroundJob.Id;
  claimId: string;
  outcome: JobHandlerOutcome;
  signal?: AbortSignal;
};

function _buildFinishArgs(
  options: Readonly<{
    jobId: BackgroundJob.Id;
    claimId: string;
    outcome: JobHandlerOutcome;
  }>,
): FinishArgs {
  const { jobId, claimId, outcome } = options;
  return matchLiteral(outcome.status, {
    succeeded: (): FinishArgs => {
      return {
        p_job_id: jobId,
        p_claim_id: claimId,
        p_status: "succeeded",
        p_result: outcome.status === "succeeded" ? outcome.result : {},
      };
    },
    failed: (): FinishArgs => {
      return {
        p_job_id: jobId,
        p_claim_id: claimId,
        p_status: "failed",
        p_error_code:
          outcome.status === "failed" ? outcome.errorCode : "invalid_outcome",
        ...(outcome.status === "failed" && outcome.result
          ? { p_result: outcome.result }
          : {}),
      };
    },
    cancelled: (): FinishArgs => {
      return {
        p_job_id: jobId,
        p_claim_id: claimId,
        p_status: "cancelled",
      };
    },
  });
}

async function _claimNext(
  options: Readonly<RpcContext & { signal?: AbortSignal }>,
): Promise<ClaimNextResult | undefined> {
  const data = await executeJobStoreRpc({
    operation: "Claiming a job",
    rpcTimeoutMs: options.rpcTimeoutMs,
    callerSignal: options.signal,
    call: (effectiveSignal) => {
      return options.supabaseAdminClient
        .rpc("background_jobs__claim_next")
        .abortSignal(effectiveSignal);
    },
  });
  return parseClaimedJobRows(data);
}

async function _heartbeat(
  options: Readonly<HeartbeatOptions>,
): Promise<boolean> {
  const data = await executeJobStoreRpc({
    operation: "Writing a heartbeat",
    rpcTimeoutMs: options.rpcTimeoutMs,
    callerSignal: options.signal,
    call: (effectiveSignal) => {
      return options.supabaseAdminClient
        .rpc("background_jobs__heartbeat", {
          p_job_id: options.jobId,
          p_claim_id: options.claimId,
          p_progress_current: options.progressCurrent,
          p_progress_total: options.progressTotal,
        })
        .abortSignal(effectiveSignal);
    },
  });
  if (typeof data !== "boolean") {
    throw Object.assign(
      new Error("Writing a heartbeat returned an unexpected response."),
      { code: "invalid_response" },
    );
  }
  return data;
}

async function _saveState(options: Readonly<StateWriteOptions>): Promise<void> {
  await executeJobStoreRpc({
    operation: "Saving job state",
    rpcTimeoutMs: options.rpcTimeoutMs,
    callerSignal: options.signal,
    call: (effectiveSignal) => {
      return options.supabaseAdminClient
        .rpc("background_jobs__save_state", {
          p_job_id: options.jobId,
          p_claim_id: options.claimId,
          // RPC Args require Json. Handler checkpoint state is unknown.
          p_state: options.state as Json,
        })
        .abortSignal(effectiveSignal);
    },
  });
}

async function _finish(options: Readonly<FinishOptions>): Promise<void> {
  await executeJobStoreRpc({
    operation: "Finishing a job",
    rpcTimeoutMs: options.rpcTimeoutMs,
    callerSignal: options.signal,
    call: (effectiveSignal) => {
      return options.supabaseAdminClient
        .rpc(
          "background_jobs__finish",
          _buildFinishArgs({
            jobId: options.jobId,
            claimId: options.claimId,
            outcome: options.outcome,
          }),
        )
        .abortSignal(effectiveSignal);
    },
  });
}

async function _release(options: Readonly<StateWriteOptions>): Promise<void> {
  await executeJobStoreRpc({
    operation: "Releasing a job",
    rpcTimeoutMs: options.rpcTimeoutMs,
    callerSignal: options.signal,
    call: (effectiveSignal) => {
      return options.supabaseAdminClient
        .rpc("background_jobs__release", {
          p_job_id: options.jobId,
          p_claim_id: options.claimId,
          // RPC Args require Json. Handler checkpoint state is unknown.
          p_state: options.state as Json,
        })
        .abortSignal(effectiveSignal);
    },
  });
}

/**
 * Creates a `JobStore` backed by the service-role `background_jobs__*`
 * database functions, with bounded per-RPC deadlines and claim fencing. Used
 * at server startup to give `createWorkLoop` live queue persistence.
 */
export function createSupabaseJobStore(
  options: Readonly<{
    supabaseAdminClient: JobStoreRpcClient;
    rpcTimeoutMs?: number;
    claimTimeoutMs?: number;
  }>,
): JobStore & Required<Pick<JobStore, "bindGeocodeRun">> {
  const rpcTimeoutMs = options.rpcTimeoutMs ?? JOB_STORE_RPC_TIMEOUT_MS;
  const claimTimeoutMs =
    options.claimTimeoutMs ??
    options.rpcTimeoutMs ??
    JOB_STORE_CLAIM_TIMEOUT_MS;
  const context: RpcContext = {
    supabaseAdminClient: options.supabaseAdminClient,
    rpcTimeoutMs,
  };
  return {
    claimNext: (signal) => {
      return _claimNext({
        supabaseAdminClient: options.supabaseAdminClient,
        rpcTimeoutMs: claimTimeoutMs,
        signal,
      });
    },
    heartbeat: (params) => {
      return _heartbeat({ ...context, ...params });
    },
    saveState: (params) => {
      return _saveState({ ...context, ...params });
    },
    finish: (params) => {
      return _finish({ ...context, ...params });
    },
    release: (params) => {
      return _release({ ...context, ...params });
    },
    bindGeocodeRun: (bindOptions) => {
      return createSupabaseGeocodeDatasetStore({
        ...bindOptions,
        supabaseAdminClient: options.supabaseAdminClient,
        rpcTimeoutMs,
      });
    },
  };
}
