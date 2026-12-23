import { getEventListeners } from "node:events";
import {
  CLAIM_ID,
  createAbortingStore,
  createFakeRpcClient,
  JOB_ID,
} from "@job-server/jobStore/createSupabaseJobStore/__tests__/createSupabaseJobStore.fixtures";
import {
  createSupabaseJobStore,
  JOB_STORE_CLAIM_TIMEOUT_MS,
  JOB_STORE_RPC_TIMEOUT_MS,
} from "@job-server/jobStore/createSupabaseJobStore/createSupabaseJobStore";
import { afterEach, describe, expect, it, vi } from "vitest";

describe("createSupabaseJobStore abort signals", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it.each(["success", "RPC error", "thrown error"] as const)(
    "removes both abort listeners after %s",
    async (outcome) => {
      const caller = new AbortController();
      const timeout = new AbortController();
      vi.spyOn(AbortSignal, "timeout").mockReturnValue(timeout.signal);
      const fake = createFakeRpcClient(async () => {
        if (outcome === "thrown error") {
          throw new Error("RPC failed");
        }
        return {
          data: null,
          error: outcome === "RPC error" ? { code: "XX000" } : undefined,
        };
      });
      const store = createSupabaseJobStore({
        supabaseAdminClient: fake.client,
      });

      const [result] = await Promise.allSettled([
        store.saveState({
          jobId: JOB_ID,
          claimId: CLAIM_ID,
          state: {},
          signal: caller.signal,
        }),
      ]);

      expect(result?.status).toBe(
        outcome === "success" ? "fulfilled" : "rejected",
      );
      expect(getEventListeners(caller.signal, "abort")).toEqual([]);
      expect(getEventListeners(timeout.signal, "abort")).toEqual([]);
    },
  );

  it("propagates caller abort to the RPC signal and maps failures to aborted", async () => {
    const store = createAbortingStore({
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
    const store = createAbortingStore({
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

  it("reuses an already-aborted caller signal without allocating a timeout signal", async () => {
    const timeoutSpy = vi.spyOn(AbortSignal, "timeout");
    const controller = new AbortController();
    controller.abort(new Error("Already stopped"));
    const fake = createFakeRpcClient(async () => {
      throw new DOMException("Aborted", "AbortError");
    });
    const store = createSupabaseJobStore({
      supabaseAdminClient: fake.client,
      rpcTimeoutMs: 5_000,
    });

    await expect(store.claimNext(controller.signal)).rejects.toMatchObject({
      message: "Claiming a job failed.",
      code: "aborted",
    });
    expect(timeoutSpy).not.toHaveBeenCalled();
    expect(fake.calls[0]?.signal).toBe(controller.signal);
  });

  it("classifies as aborted when caller aborts before the timeout also fires", async () => {
    const controller = new AbortController();
    const settleRpc = Promise.withResolvers<void>();
    const fake = createFakeRpcClient(async () => {
      await settleRpc.promise;
      return { data: null, error: { code: "" } };
    });
    const store = createSupabaseJobStore({
      supabaseAdminClient: fake.client,
      rpcTimeoutMs: 20,
    });

    const pending = store.saveState({
      jobId: JOB_ID,
      claimId: CLAIM_ID,
      state: {},
      signal: controller.signal,
    });
    controller.abort(new Error("Caller stopped first"));
    await new Promise((resolve) => {
      setTimeout(resolve, 40);
    });
    settleRpc.resolve();

    await expect(pending).rejects.toMatchObject({
      message: "Saving job state failed.",
      code: "aborted",
    });
  });

  it("classifies as timeout when the timeout fires before caller also aborts", async () => {
    const controller = new AbortController();
    const settleRpc = Promise.withResolvers<void>();
    const fake = createFakeRpcClient(async () => {
      await settleRpc.promise;
      throw new Error("RPC cancelled");
    });
    const store = createSupabaseJobStore({
      supabaseAdminClient: fake.client,
      rpcTimeoutMs: 20,
    });

    const pending = store.saveState({
      jobId: JOB_ID,
      claimId: CLAIM_ID,
      state: {},
      signal: controller.signal,
    });
    await new Promise((resolve) => {
      setTimeout(resolve, 40);
    });
    controller.abort(new Error("Caller stopped second"));
    settleRpc.resolve();

    await expect(pending).rejects.toMatchObject({
      message: "Saving job state failed.",
      code: "timeout",
    });
  });

  it("passes claim and RPC timeout constants to AbortSignal.timeout", async () => {
    const timeoutSpy = vi.spyOn(AbortSignal, "timeout");
    const fake = createFakeRpcClient(async (call) => {
      return call.functionName === "background_jobs__heartbeat"
        ? { data: true, error: undefined }
        : call.functionName === "background_jobs__claim_next"
          ? { data: [], error: undefined }
          : { data: null, error: undefined };
    });
    const store = createSupabaseJobStore({ supabaseAdminClient: fake.client });

    await store.claimNext();
    await store.heartbeat({
      jobId: JOB_ID,
      claimId: CLAIM_ID,
      progressCurrent: 0,
      progressTotal: 1,
    });
    await store.saveState({ jobId: JOB_ID, claimId: CLAIM_ID, state: {} });
    await store.finish({
      jobId: JOB_ID,
      claimId: CLAIM_ID,
      outcome: { status: "cancelled" },
    });
    await store.release({ jobId: JOB_ID, claimId: CLAIM_ID, state: {} });

    expect(timeoutSpy.mock.calls).toEqual([
      [JOB_STORE_CLAIM_TIMEOUT_MS],
      [JOB_STORE_RPC_TIMEOUT_MS],
      [JOB_STORE_RPC_TIMEOUT_MS],
      [JOB_STORE_RPC_TIMEOUT_MS],
      [JOB_STORE_RPC_TIMEOUT_MS],
    ]);
  });

  it("honors claimTimeoutMs independently while preserving rpcTimeoutMs fallback for claimNext", async () => {
    const timeoutSpy = vi.spyOn(AbortSignal, "timeout");
    const fake = createFakeRpcClient(async (call) => {
      return {
        data: call.functionName === "background_jobs__claim_next" ? [] : null,
        error: undefined,
      };
    });

    const claimOverrideStore = createSupabaseJobStore({
      supabaseAdminClient: fake.client,
      claimTimeoutMs: 750,
    });
    await claimOverrideStore.claimNext();
    await claimOverrideStore.release({
      jobId: JOB_ID,
      claimId: CLAIM_ID,
      state: {},
    });

    const bothOverrideStore = createSupabaseJobStore({
      supabaseAdminClient: fake.client,
      rpcTimeoutMs: 2_500,
      claimTimeoutMs: 400,
    });
    await bothOverrideStore.claimNext();
    await bothOverrideStore.release({
      jobId: JOB_ID,
      claimId: CLAIM_ID,
      state: {},
    });

    const rpcFallbackStore = createSupabaseJobStore({
      supabaseAdminClient: fake.client,
      rpcTimeoutMs: 1_200,
    });
    await rpcFallbackStore.claimNext();
    await rpcFallbackStore.release({
      jobId: JOB_ID,
      claimId: CLAIM_ID,
      state: {},
    });

    expect(timeoutSpy.mock.calls).toEqual([
      [750],
      [JOB_STORE_RPC_TIMEOUT_MS],
      [400],
      [2_500],
      [1_200],
      [1_200],
    ]);
  });

  it("aborts a stalled claimNext at claimTimeoutMs with timeout code", async () => {
    const fake = createFakeRpcClient((call) => {
      return new Promise((_resolve, reject) => {
        call.signal?.addEventListener(
          "abort",
          () => {
            reject(new DOMException("Claim timed out", "TimeoutError"));
          },
          { once: true },
        );
      });
    });
    const store = createSupabaseJobStore({
      supabaseAdminClient: fake.client,
      rpcTimeoutMs: 5_000,
      claimTimeoutMs: 25,
    });

    await expect(store.claimNext()).rejects.toMatchObject({
      message: "Claiming a job failed.",
      code: "timeout",
    });
  });
});
