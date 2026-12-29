import { createSupabaseJobStore } from "@job-server/jobStore/createSupabaseJobStore/createSupabaseJobStore";
import { uuid } from "$/lib/uuid";
import type { ResolvedGeocodeAddress } from "$/utils/geocoding/geocodeResolution.types";
import type { GeocodeDatasetStore } from "@job-server/jobHandlers/geocodeDataset/GeocodeDatasetJob.types";
import type { JobStoreRpcClient } from "@job-server/jobStore/createSupabaseJobStore/createSupabaseJobStore";
import type { JobStore } from "@job-server/jobStore/JobStore.types";

/** Synthetic job ID used across `createSupabaseJobStore` tests. */
export const JOB_ID = uuid<"BackgroundJob">(
  "33333333-3333-4333-8333-333333333333",
);

/** Synthetic claim token used across `createSupabaseJobStore` tests. */
export const CLAIM_ID = "55555555-5555-4555-8555-555555555555";

/** Alternate claim token used to verify per-claim fencing isolation. */
export const CLAIM_ID_B = "66666666-6666-4666-8666-666666666666";

/** Synthetic submission ID used across geocoding store tests. */
export const SUBMISSION_ID = "77777777-7777-4777-8777-777777777777";

/** Alternate submission ID for multi-submission inspect responses. */
export const SUBMISSION_ID_B = "88888888-8888-4888-8888-888888888888";

/** Valid UTC ISO-8601 deadline timestamp with microsecond precision. */
export const VALID_DEADLINE_AT = "2026-12-29T10:30:00.123456Z";

/** Valid opaque provider batch identifier used across geocoding store tests. */
export const VALID_BATCH_ID = "batch_abc123_ok";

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
  functionName: string;
  args: unknown;
  signal: AbortSignal | undefined;
};

/** Response shape produced by fake RPC handlers in store tests. */
export type FakeRpcResponse = {
  data: unknown;
  error:
    | {
        code?: string;
        message?: string;
        details?: string;
        hint?: string;
      }
    | undefined;
};

function _makeRpcResponseFromFake(response: FakeRpcResponse): {
  data: unknown;
  error: NonNullable<FakeRpcResponse["error"]> | null;
} {
  return {
    data: response.data,
    error: response.error ?? null,
  };
}

/** Creates a fake `JobStoreRpcClient` that records calls and delegates. */
export function createFakeRpcClient(
  execute: (call: Readonly<RecordedRpcCall>) => Promise<FakeRpcResponse>,
): { calls: RecordedRpcCall[]; client: JobStoreRpcClient } {
  const calls: RecordedRpcCall[] = [];
  const rpc = (functionName: string, args?: unknown) => {
    const call: RecordedRpcCall = { functionName, args, signal: undefined };
    calls.push(call);
    const then: PromiseLike<
      ReturnType<typeof _makeRpcResponseFromFake>
    >["then"] = (onfulfilled, onrejected) => {
      return execute(call)
        .then(_makeRpcResponseFromFake)
        .then(onfulfilled, onrejected);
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

function _createAbortingRpcExecute(
  errorName: "AbortError" | "TimeoutError",
): (call: Readonly<RecordedRpcCall>) => Promise<FakeRpcResponse> {
  const modes: Array<"error_result" | "throw"> = ["error_result", "throw"];
  return (call) => {
    const mode = modes.shift();
    const onAbort = async (): Promise<FakeRpcResponse> => {
      if (mode === "throw") {
        throw new DOMException("Failed for 350 Fifth Avenue", errorName);
      }
      return {
        data: null,
        error: {
          code: "",
          message: `${errorName}: 350 Fifth Avenue`,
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
  };
}

/** Creates a store whose fake RPC rejects or returns an error when aborted. */
export function createAbortingStore(
  options: Readonly<{
    rpcTimeoutMs: number;
    errorName: "AbortError" | "TimeoutError";
  }>,
): JobStore {
  const fake = createFakeRpcClient(
    _createAbortingRpcExecute(options.errorName),
  );
  return createSupabaseJobStore({
    supabaseAdminClient: fake.client,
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

/** Builds a valid raw `geocoding_submissions__inspect` JSON response. */
export function makeInspectOkData(): Record<string, unknown> {
  return {
    kind: "ok",
    covered: [
      { chainIndex: 0, status: "found", source: "provider" },
      { chainIndex: 1, status: "not_found", source: "manual" },
    ],
    submissions: [
      {
        submissionId: SUBMISSION_ID,
        sequenceNo: 0,
        level: 0,
        textRefs: [0, 1],
        lookupCount: 2,
        firstCount: 2,
        status: "accepted",
        providerBatchId: VALID_BATCH_ID,
        deadlineAt: VALID_DEADLINE_AT,
        retryUsed: true,
      },
      {
        submissionId: SUBMISSION_ID_B,
        sequenceNo: 1,
        level: 1,
        textRefs: [2],
        lookupCount: 1,
        firstCount: 0,
        status: "reserved",
        providerBatchId: null,
        deadlineAt: null,
        retryUsed: false,
      },
    ],
    lookupCount: 2,
  };
}

/** Builds a valid resolved matched address for provider upsert tests. */
export function makeResolvedFoundAddress(): ResolvedGeocodeAddress {
  return {
    addressKey: "350 fifth ave",
    addressText: "350 Fifth Avenue",
    status: "found",
    latitude: 40.7484,
    longitude: -73.9857,
    precision: "address",
    matchedLevel: 0,
    matchedLabel: "350 Fifth Avenue, New York",
    confidence: 0.95,
  };
}

/** Builds a valid resolved not-found address for provider upsert tests. */
export function makeResolvedNotFoundAddress(): ResolvedGeocodeAddress {
  return {
    addressKey: "unknown lane",
    addressText: "Unknown Lane",
    status: "not_found",
    latitude: undefined,
    longitude: undefined,
    precision: undefined,
    matchedLevel: undefined,
    matchedLabel: undefined,
    confidence: undefined,
  };
}

/** Captures unhandled rejections raised while `run` executes. */
export async function collectUnhandledRejections(
  run: () => Promise<void>,
): Promise<unknown[]> {
  const rejections: unknown[] = [];
  const onUnhandled = (reason: unknown) => {
    rejections.push(reason);
  };
  process.on("unhandledRejection", onUnhandled);
  try {
    await run();
    await new Promise((resolve) => {
      setTimeout(resolve, 10);
    });
  } finally {
    process.off("unhandledRejection", onUnhandled);
  }
  return rejections;
}

/**
 * Builds the normalized `GeocodeStoreInspectOutcome` matching
 * `makeInspectOkData`.
 */
export function makeExpectedInspectOk(): Record<string, unknown> {
  return {
    kind: "ok",
    covered: [
      { chainIndex: 0, status: "found", source: "provider" },
      { chainIndex: 1, status: "not_found", source: "manual" },
    ],
    submissions: [
      {
        submissionId: SUBMISSION_ID,
        sequenceNo: 0,
        level: 0,
        textRefs: [0, 1],
        lookupCount: 2,
        firstCount: 2,
        status: "accepted",
        providerBatchId: VALID_BATCH_ID,
        deadlineAt: VALID_DEADLINE_AT,
        retryUsed: true,
      },
      {
        submissionId: SUBMISSION_ID_B,
        sequenceNo: 1,
        level: 1,
        textRefs: [2],
        lookupCount: 1,
        firstCount: 0,
        status: "reserved",
        providerBatchId: undefined,
        deadlineAt: undefined,
        retryUsed: false,
      },
    ],
    lookupCount: 2,
  };
}

type BindSupabaseGeocodeStoreOptions = {
  client: JobStoreRpcClient;
  claimId?: string;
  signal?: AbortSignal;
  onLost?: () => void;
  rpcTimeoutMs?: number;
};

/** Binds a `GeocodeDatasetStore` from `createSupabaseJobStore` for tests. */
export function bindSupabaseGeocodeStore(
  options: Readonly<BindSupabaseGeocodeStoreOptions>,
): GeocodeDatasetStore {
  return createSupabaseJobStore({
    supabaseAdminClient: options.client,
    rpcTimeoutMs: options.rpcTimeoutMs,
  }).bindGeocodeRun({
    jobId: JOB_ID,
    claimId: options.claimId ?? CLAIM_ID,
    signal: options.signal ?? new AbortController().signal,
    onLost: options.onLost ?? (() => {}),
  });
}
