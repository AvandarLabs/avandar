import { createSupabaseJobStore } from "@job-server/jobStore/createSupabaseJobStore";
import type { BackgroundJob } from "$/models/jobs/BackgroundJob/BackgroundJob";
import type { JobStoreRpcClient } from "@job-server/jobStore/createSupabaseJobStore";
import type { JobStore } from "@job-server/jobStore/JobStore.types";

/** Synthetic job ID used across `createSupabaseJobStore` tests. */
export const JOB_ID =
  "33333333-3333-4333-8333-333333333333" as BackgroundJob.Id;

/** Synthetic claim token used across `createSupabaseJobStore` tests. */
export const CLAIM_ID = "55555555-5555-4555-8555-555555555555";

const CLAIMED_JOB_ROW = {
  attempt_count: 1,
  created_at: "2026-12-20T10:00:00.123456+00:00",
  created_by: "11111111-1111-4111-8111-111111111111",
  dataset_id: null,
  error_code: null,
  finished_at: null,
  heartbeat_at: "2026-12-20T10:01:00.123456+00:00",
  id: JOB_ID,
  job_type: "geocode_dataset",
  progress_current: 0,
  progress_total: 0,
  result: null,
  started_at: "2026-12-20T10:01:00.123456+00:00",
  status: "running",
  updated_at: "2026-12-20T10:01:00.123456+00:00",
  workspace_id: "44444444-4444-4444-8444-444444444444",
};

/** Builds a valid raw database row with optional field overrides. */
export function makeClaimedJobRow(
  overrides: Readonly<Record<string, unknown>> = {},
): Record<string, unknown> {
  return { ...CLAIMED_JOB_ROW, ...overrides };
}

/** Captured RPC invocation recorded by the fake RPC client. */
export type RecordedRpcCall = {
  fnName: string;
  args: unknown;
  signal: AbortSignal | undefined;
};

/** Response shape produced by fake RPC handlers in store tests. */
export type FakeRpcResponse = {
  data: unknown;
  error: {
    code?: string;
    message?: string;
    details?: string;
    hint?: string;
  } | null;
};

/** Creates a fake `JobStoreRpcClient` that records calls and delegates. */
export function createFakeRpcClient(
  execute: (call: Readonly<RecordedRpcCall>) => Promise<FakeRpcResponse>,
): { calls: RecordedRpcCall[]; client: JobStoreRpcClient } {
  const calls: RecordedRpcCall[] = [];
  const rpc = (fnName: string, args?: unknown) => {
    const call: RecordedRpcCall = { fnName, args, signal: undefined };
    calls.push(call);
    const then: PromiseLike<FakeRpcResponse>["then"] = (
      onfulfilled,
      onrejected,
    ) => {
      return execute(call).then(onfulfilled, onrejected);
    };
    const builder = {
      abortSignal: (signal: AbortSignal) => {
        call.signal = signal;
        return builder;
      },
      then,
    };
    return builder;
  };
  return { calls, client: { rpc } };
}

/** Creates a store whose fake RPC rejects or returns an error when aborted. */
export function createAbortingStore(
  options: Readonly<{
    rpcTimeoutMs: number;
    errorName: "AbortError" | "TimeoutError";
  }>,
): JobStore {
  const modes: Array<"error_result" | "throw"> = ["error_result", "throw"];
  const fake = createFakeRpcClient((call) => {
    const mode = modes.shift();
    const onAbort = async (): Promise<FakeRpcResponse> => {
      if (mode === "throw") {
        throw new DOMException(
          "Failed for 350 Fifth Avenue",
          options.errorName,
        );
      }
      return {
        data: null,
        error: {
          code: "",
          message: `${options.errorName}: 350 Fifth Avenue`,
        },
      };
    };
    const { signal } = call;
    if (!signal) {
      return Promise.reject(new Error("Missing abort signal."));
    }
    if (signal.aborted) {
      return onAbort();
    }
    return new Promise((resolve, reject) => {
      signal.addEventListener(
        "abort",
        () => {
          onAbort().then(resolve, reject);
        },
        { once: true },
      );
    });
  });
  return createSupabaseJobStore(fake.client, {
    rpcTimeoutMs: options.rpcTimeoutMs,
  });
}

/** Builds a raw claim row with optional field overrides. */
export function makeClaimRow(
  overrides: Readonly<Record<string, unknown>> = {},
): Record<string, unknown> {
  return {
    job: CLAIMED_JOB_ROW,
    payload: { stepCount: 2 },
    state: { completedSteps: 1 },
    claim_id: CLAIM_ID,
    ...overrides,
  };
}
