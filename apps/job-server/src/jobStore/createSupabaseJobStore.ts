import { parseClaimedJobRows } from "@job-server/jobStore/parseClaimedJobRows/parseClaimedJobRows";
import type { BackgroundJob } from "$/models/jobs/BackgroundJob/BackgroundJob";
import type { Database, Json } from "$/types/database.types";
import type { JobHandlerOutcome } from "@job-server/jobHandlers/JobHandler.types";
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

type RpcResponse = {
  data: unknown;
  error: Readonly<{ code?: string }> | null;
};

type AbortableRpcRequest = PromiseLike<RpcResponse> & {
  abortSignal: (signal: AbortSignal) => PromiseLike<RpcResponse>;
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

type AbortSignalContext = {
  effectiveSignal: AbortSignal;
  timeoutSignal: AbortSignal | undefined;
  callerSignal?: AbortSignal;
};

function _didTimeoutAbort(options: Readonly<AbortSignalContext>): boolean {
  return (
    options.timeoutSignal !== undefined &&
    options.timeoutSignal.aborted &&
    options.effectiveSignal.reason === options.timeoutSignal.reason
  );
}

function _buildAbortSignalContext(
  options: Readonly<{ rpcTimeoutMs: number; callerSignal?: AbortSignal }>,
): AbortSignalContext {
  if (options.callerSignal?.aborted) {
    return {
      effectiveSignal: options.callerSignal,
      timeoutSignal: undefined,
      callerSignal: options.callerSignal,
    };
  }
  const timeoutSignal = AbortSignal.timeout(options.rpcTimeoutMs);
  return {
    effectiveSignal:
      options.callerSignal === undefined
        ? timeoutSignal
        : AbortSignal.any([timeoutSignal, options.callerSignal]),
    timeoutSignal,
    callerSignal: options.callerSignal,
  };
}

function _getResponseErrorCode(
  options: Readonly<AbortSignalContext & { errorCode?: string }>,
): string {
  if (_didTimeoutAbort(options)) {
    return "timeout";
  }
  if (options.callerSignal?.aborted) {
    return "aborted";
  }
  return options.errorCode?.trim() || "unknown";
}

function _getThrownErrorCode(
  options: Readonly<AbortSignalContext & { error: unknown }>,
): string {
  if (_didTimeoutAbort(options)) {
    return "timeout";
  }
  if (options.callerSignal?.aborted) {
    return "aborted";
  }
  if (options.error instanceof Error) {
    if (options.error.name === "TimeoutError") {
      return "timeout";
    }
    if (options.error.name === "AbortError") {
      return "aborted";
    }
    if ("code" in options.error && typeof options.error.code === "string") {
      return options.error.code.trim() || "unknown";
    }
  }
  return "unknown";
}

/**
 * Throws when a call failed. The error carries a safe code and a fixed
 * message. Original Postgres or PostgREST messages and details are dropped,
 * since they can echo stored values.
 */
function _throwIfError(
  options: Readonly<{
    error: Readonly<{ code?: string }> | null;
    operation: string;
    signalContext: Readonly<AbortSignalContext>;
  }>,
): void {
  if (options.error !== null) {
    throw Object.assign(new Error(`${options.operation} failed.`), {
      code: _getResponseErrorCode({
        errorCode: options.error.code,
        ...options.signalContext,
      }),
    });
  }
}

async function _executeRpc(
  options: Readonly<{
    operation: string;
    rpcTimeoutMs: number;
    callerSignal?: AbortSignal;
    call: (effectiveSignal: AbortSignal) => PromiseLike<RpcResponse>;
  }>,
): Promise<unknown> {
  const signalContext = _buildAbortSignalContext({
    rpcTimeoutMs: options.rpcTimeoutMs,
    callerSignal: options.callerSignal,
  });
  let response: RpcResponse;
  try {
    response = await options.call(signalContext.effectiveSignal);
  } catch (error) {
    throw Object.assign(new Error(`${options.operation} failed.`), {
      code: _getThrownErrorCode({ error, ...signalContext }),
    });
  }
  _throwIfError({
    error: response.error,
    operation: options.operation,
    signalContext,
  });
  return response.data;
}

function _buildFinishArgs(
  options: Readonly<{
    jobId: BackgroundJob.Id;
    claimId: string;
    outcome: JobHandlerOutcome;
  }>,
): FinishArgs {
  const { jobId, claimId, outcome } = options;
  switch (outcome.status) {
    case "succeeded":
      return {
        p_job_id: jobId,
        p_claim_id: claimId,
        p_status: "succeeded",
        p_result: outcome.result as Json,
      };
    case "failed":
      return {
        p_job_id: jobId,
        p_claim_id: claimId,
        p_status: "failed",
        p_error_code: outcome.errorCode,
        ...(outcome.result ? { p_result: outcome.result as Json } : {}),
      };
    case "cancelled":
      return {
        p_job_id: jobId,
        p_claim_id: claimId,
        p_status: "cancelled",
      };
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
  options: Readonly<RpcContext & { signal?: AbortSignal }>,
): Promise<ClaimNextResult | undefined> {
  const data = await _executeRpc({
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
  const data = await _executeRpc({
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
  await _executeRpc({
    operation: "Saving job state",
    rpcTimeoutMs: options.rpcTimeoutMs,
    callerSignal: options.signal,
    call: (effectiveSignal) => {
      return options.supabaseAdminClient
        .rpc("background_jobs__save_state", {
          p_job_id: options.jobId,
          p_claim_id: options.claimId,
          p_state: options.state as Json,
        })
        .abortSignal(effectiveSignal);
    },
  });
}

async function _finish(options: Readonly<FinishOptions>): Promise<void> {
  await _executeRpc({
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
  await _executeRpc({
    operation: "Releasing a job",
    rpcTimeoutMs: options.rpcTimeoutMs,
    callerSignal: options.signal,
    call: (effectiveSignal) => {
      return options.supabaseAdminClient
        .rpc("background_jobs__release", {
          p_job_id: options.jobId,
          p_claim_id: options.claimId,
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
  supabaseAdminClient: JobStoreRpcClient,
  options: Readonly<{ rpcTimeoutMs?: number; claimTimeoutMs?: number }> = {},
): JobStore {
  const rpcTimeoutMs = options.rpcTimeoutMs ?? JOB_STORE_RPC_TIMEOUT_MS;
  const claimTimeoutMs =
    options.claimTimeoutMs ??
    options.rpcTimeoutMs ??
    JOB_STORE_CLAIM_TIMEOUT_MS;
  const context: RpcContext = {
    supabaseAdminClient,
    rpcTimeoutMs,
  };
  return {
    claimNext: (params) => {
      return _claimNext({
        supabaseAdminClient,
        rpcTimeoutMs: claimTimeoutMs,
        signal: params?.signal,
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
  };
}
