import {
  createSupabaseJobStore,
  JOB_STORE_RPC_TIMEOUT_MS,
} from "@job-server/jobStore/createSupabaseJobStore";
import { describe, expect, it } from "vitest";
import type { BackgroundJob } from "$/models/jobs/BackgroundJob/BackgroundJob";
import type { JobHandlerOutcome } from "@job-server/jobHandlers/JobHandler.types";
import type { JobStoreRpcClient } from "@job-server/jobStore/createSupabaseJobStore";
import type { JobStore } from "@job-server/jobStore/JobStore.types";

const JOB_ID = "33333333-3333-4333-8333-333333333333" as BackgroundJob.Id;
const CLAIM_ID = "55555555-5555-4555-8555-555555555555";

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

type RecordedRpcCall = {
  fnName: string;
  args: unknown;
  signal: AbortSignal | undefined;
};

type FakeRpcResponse = {
  data: unknown;
  error: {
    code?: string;
    message?: string;
    details?: string;
    hint?: string;
  } | null;
};

function _createFakeRpcClient(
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

function _createAbortingStore(
  options: Readonly<{
    rpcTimeoutMs: number;
    errorName: "AbortError" | "TimeoutError";
  }>,
): JobStore {
  const modes: Array<"error_result" | "throw"> = ["error_result", "throw"];
  const fake = _createFakeRpcClient((call) => {
    const mode = modes.shift();
    const onAbort = async (): Promise<FakeRpcResponse> => {
      if (mode === "throw") {
        throw new DOMException("Failed for 350 Fifth Avenue", options.errorName);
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

function _claimRow(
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

describe("createSupabaseJobStore", () => {
  it("exports a 10-second default RPC timeout", () => {
    expect(JOB_STORE_RPC_TIMEOUT_MS).toBe(10_000);
  });

  it("returns undefined on an empty claim and attaches an abort signal", async () => {
    const fake = _createFakeRpcClient(async () => {
      return { data: [], error: null };
    });
    const store = createSupabaseJobStore(fake.client);
    await expect(store.claimNext()).resolves.toBeUndefined();
    expect(fake.calls[0]?.fnName).toBe("background_jobs__claim_next");
    expect(fake.calls[0]?.signal).toBeInstanceOf(AbortSignal);
  });

  it("parses a claimed job row with its private claimId", async () => {
    const fake = _createFakeRpcClient(async () => {
      return { data: [_claimRow()], error: null };
    });
    const store = createSupabaseJobStore(fake.client);
    await expect(store.claimNext()).resolves.toEqual({
      kind: "claimed",
      claimedJob: {
        job: expect.objectContaining({ id: JOB_ID }),
        payload: { stepCount: 2 },
        state: { completedSteps: 1 },
        claimId: CLAIM_ID,
      },
    });
  });

  it("returns unparseable results for unknown future types and malformed rows", async () => {
    const responses = [
      [_claimRow({ job: { ...CLAIMED_JOB_ROW, job_type: "export_report" } })],
      [
        _claimRow({
          job: { ...CLAIMED_JOB_ROW, status: "unexpected_status" },
        }),
      ],
    ];
    const fake = _createFakeRpcClient(async () => {
      return { data: responses.shift(), error: null };
    });
    const store = createSupabaseJobStore(fake.client);
    await expect(store.claimNext()).resolves.toEqual({
      kind: "unparseable",
      jobId: JOB_ID,
      claimId: CLAIM_ID,
      errorCode: "unsupported_job_type",
    });
    await expect(store.claimNext()).resolves.toEqual({
      kind: "unparseable",
      jobId: JOB_ID,
      claimId: CLAIM_ID,
      errorCode: "invalid_payload",
    });
  });

  it("throws when a claimed row lacks a trusted job.id or claim_id", async () => {
    const fake = _createFakeRpcClient(async () => {
      return {
        data: [_claimRow({ job: { ...CLAIMED_JOB_ROW, id: "bad" } })],
        error: null,
      };
    });
    const store = createSupabaseJobStore(fake.client);
    await expect(store.claimNext()).rejects.toThrow();
  });

  it("maps RPC errors safely without leaking Postgres messages or details", async () => {
    const fake = _createFakeRpcClient(async () => {
      return {
        data: null,
        error: {
          code: "57P01",
          message: "Failed near 350 Fifth Avenue",
          details: "Row contained secret value",
          hint: "Internal hint",
        },
      };
    });
    const caught = await createSupabaseJobStore(fake.client)
      .claimNext()
      .catch((error: unknown) => {
        return error;
      });
    expect(caught).toBeInstanceOf(Error);
    expect(caught).toMatchObject({
      message: "Claiming a job failed.",
      code: "57P01",
    });
    expect(JSON.stringify(caught)).not.toContain("Fifth Avenue");
    expect((caught as Error).message).not.toContain("Fifth Avenue");
  });

  it("sends p_claim_id on heartbeat and returns the boolean response", async () => {
    const results = [true, false];
    const fake = _createFakeRpcClient(async () => {
      return { data: results.shift(), error: null };
    });
    const store = createSupabaseJobStore(fake.client);
    const params = {
      jobId: JOB_ID,
      claimId: CLAIM_ID,
      progressCurrent: 3,
      progressTotal: 10,
    };
    await expect(store.heartbeat(params)).resolves.toBe(true);
    await expect(store.heartbeat(params)).resolves.toBe(false);
    expect(fake.calls[0]).toMatchObject({
      fnName: "background_jobs__heartbeat",
      args: {
        p_job_id: JOB_ID,
        p_claim_id: CLAIM_ID,
        p_progress_current: 3,
        p_progress_total: 10,
      },
    });
    expect(fake.calls[0]?.signal).toBeInstanceOf(AbortSignal);
  });

  it.each<unknown>([null, "true", 1])(
    "throws invalid_response when heartbeat returns non-boolean %j",
    async (badData) => {
      const fake = _createFakeRpcClient(async () => {
        return { data: badData, error: null };
      });
      const store = createSupabaseJobStore(fake.client);
      await expect(
        store.heartbeat({
          jobId: JOB_ID,
          claimId: CLAIM_ID,
          progressCurrent: 0,
          progressTotal: 1,
        }),
      ).rejects.toMatchObject({ code: "invalid_response" });
    },
  );

  it("sends p_claim_id on saveState and release with abort signals", async () => {
    const fake = _createFakeRpcClient(async () => {
      return { data: null, error: null };
    });
    const store = createSupabaseJobStore(fake.client);
    const params = { jobId: JOB_ID, claimId: CLAIM_ID, state: { step: 2 } };
    await store.saveState(params);
    await store.release(params);
    expect(fake.calls[0]).toMatchObject({
      fnName: "background_jobs__save_state",
      args: { p_job_id: JOB_ID, p_claim_id: CLAIM_ID, p_state: { step: 2 } },
    });
    expect(fake.calls[1]).toMatchObject({
      fnName: "background_jobs__release",
      args: { p_job_id: JOB_ID, p_claim_id: CLAIM_ID, p_state: { step: 2 } },
    });
    expect(fake.calls[0]?.signal).toBeInstanceOf(AbortSignal);
    expect(fake.calls[1]?.signal).toBeInstanceOf(AbortSignal);
  });

  it.each<[string, JobHandlerOutcome, Record<string, unknown>]>([
    [
      "succeeded",
      { status: "succeeded", result: { foundCount: 5 } },
      {
        p_job_id: JOB_ID,
        p_claim_id: CLAIM_ID,
        p_status: "succeeded",
        p_result: { foundCount: 5 },
      },
    ],
    [
      "failed with result",
      {
        status: "failed",
        errorCode: "provider_unavailable",
        result: { foundCount: 2 },
      },
      {
        p_job_id: JOB_ID,
        p_claim_id: CLAIM_ID,
        p_status: "failed",
        p_error_code: "provider_unavailable",
        p_result: { foundCount: 2 },
      },
    ],
    [
      "failed without result",
      { status: "failed", errorCode: "gave_up" },
      {
        p_job_id: JOB_ID,
        p_claim_id: CLAIM_ID,
        p_status: "failed",
        p_error_code: "gave_up",
      },
    ],
    [
      "cancelled",
      { status: "cancelled" },
      { p_job_id: JOB_ID, p_claim_id: CLAIM_ID, p_status: "cancelled" },
    ],
  ])(
    "sends exact finish args with p_claim_id for %s",
    async (_label, outcome, expectedArgs) => {
      const fake = _createFakeRpcClient(async () => {
        return { data: null, error: null };
      });
      const store = createSupabaseJobStore(fake.client);
      await store.finish({ jobId: JOB_ID, claimId: CLAIM_ID, outcome });
      expect(fake.calls[0]?.fnName).toBe("background_jobs__finish");
      expect(fake.calls[0]?.args).toEqual(expectedArgs);
      expect(fake.calls[0]?.signal).toBeInstanceOf(AbortSignal);
    },
  );

  it("propagates caller abort to the RPC signal and maps failures to aborted", async () => {
    const store = _createAbortingStore({
      rpcTimeoutMs: 5_000,
      errorName: "AbortError",
    });
    const first = new AbortController();
    const savePromise = store.saveState({
      jobId: JOB_ID,
      claimId: CLAIM_ID,
      state: {},
      signal: first.signal,
    });
    first.abort();
    await expect(savePromise).rejects.toMatchObject({
      message: "Saving job state failed.",
      code: "aborted",
    });

    const second = new AbortController();
    const releasePromise = store.release({
      jobId: JOB_ID,
      claimId: CLAIM_ID,
      state: {},
      signal: second.signal,
    });
    second.abort();
    await expect(releasePromise).rejects.toMatchObject({
      message: "Releasing a job failed.",
      code: "aborted",
    });
  });

  it("aborts stalled RPCs at rpcTimeoutMs and maps failures to timeout", async () => {
    const store = _createAbortingStore({
      rpcTimeoutMs: 25,
      errorName: "TimeoutError",
    });
    await expect(store.claimNext()).rejects.toMatchObject({
      message: "Claiming a job failed.",
      code: "timeout",
    });
    await expect(
      store.finish({
        jobId: JOB_ID,
        claimId: CLAIM_ID,
        outcome: { status: "cancelled" },
      }),
    ).rejects.toMatchObject({
      message: "Finishing a job failed.",
      code: "timeout",
    });
  });
});
