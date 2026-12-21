import {
  CLAIM_ID,
  createAbortingStore,
  createFakeRpcClient,
  JOB_ID,
} from "@job-server/jobStore/__tests__/createSupabaseJobStore.fixtures";
import { createSupabaseJobStore } from "@job-server/jobStore/createSupabaseJobStore";
import { afterEach, describe, expect, it, vi } from "vitest";

describe("createSupabaseJobStore abort signals", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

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
    const store = createSupabaseJobStore(fake.client, { rpcTimeoutMs: 5_000 });

    await expect(
      store.claimNext({ signal: controller.signal }),
    ).rejects.toMatchObject({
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
    const store = createSupabaseJobStore(fake.client, { rpcTimeoutMs: 20 });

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
    const store = createSupabaseJobStore(fake.client, { rpcTimeoutMs: 20 });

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
});
