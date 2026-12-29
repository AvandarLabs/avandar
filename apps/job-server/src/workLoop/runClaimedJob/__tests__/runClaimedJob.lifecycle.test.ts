import { createFakeRpcClient } from "@job-server/jobStore/createSupabaseJobStore/__tests__/createSupabaseJobStore.fixtures";
import { createSupabaseJobStore } from "@job-server/jobStore/createSupabaseJobStore/createSupabaseJobStore";
import { createNoopJobHandler } from "@job-server/testing/createNoopJobHandler";
import { createTestClaimedJob } from "@job-server/testing/createTestClaimedJob";
import {
  CLAIM_ID,
  createRunClaimedJobHarness,
  createStubGeocodeDatasetStore,
  expectErrorLogEntry,
  expectFinishedRecord,
  expectStateRecord,
  HEARTBEAT_INTERVAL_MS,
  runAndAbort,
  throwLookupError,
  trackSerializedHeartbeats,
  waitForAbort,
  waitForGate,
} from "@job-server/workLoop/runClaimedJob/__tests__/runClaimedJob.fixtures";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { GeocodeDatasetStore } from "@job-server/jobHandlers/geocodeDataset/GeocodeDatasetJob.types";

describe("runClaimedJob lifecycle", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("runs the handler and finishes the job with its outcome", async () => {
    const noopRun = createNoopJobHandler().run;
    const contextKeys: string[][] = [];
    const { jobStore, logger, run } = createRunClaimedJobHarness({
      handlerRun: async (context) => {
        contextKeys.push(Object.keys(context));
        return await noopRun(context);
      },
    });
    await run();
    expect(contextKeys[0]).not.toContain("claimId");
    expect(JSON.stringify(logger.entries)).not.toContain(CLAIM_ID);
    expect(jobStore.heartbeats).toEqual([
      {
        jobId: expect.any(String),
        claimId: CLAIM_ID,
        progressCurrent: 2,
        progressTotal: 2,
      },
    ]);
    expect(jobStore.savedStates).toEqual([
      expectStateRecord({ completedSteps: 2 }),
    ]);
    expect(jobStore.finishedJobs).toEqual([
      expectFinishedRecord({
        status: "succeeded",
        result: { completedSteps: 2 },
      }),
    ]);
  });

  it("writes a heartbeat every 15 seconds while the handler runs", async () => {
    const gate = Promise.withResolvers<void>();
    const { jobStore, run } = createRunClaimedJobHarness({
      handlerRun: waitForGate(gate.promise),
    });
    const running = run();
    await vi.advanceTimersByTimeAsync(HEARTBEAT_INTERVAL_MS * 2);
    expect(jobStore.heartbeats).toHaveLength(2);
    gate.resolve();
    await running;
    await vi.advanceTimersByTimeAsync(HEARTBEAT_INTERVAL_MS * 2);
    expect(jobStore.heartbeats).toHaveLength(2);
  });

  it("releases the job with a snapshot of its latest saved state on shutdown", async () => {
    const harness = createRunClaimedJobHarness({
      handlerRun: async (context) => {
        const state = { completedSteps: 1 };
        await context.saveState(state);
        state.completedSteps = 99;
        await waitForAbort(context.shutdownSignal);
        context.shutdownSignal.throwIfAborted();
        return { status: "succeeded", result: {} };
      },
    });
    await runAndAbort(harness);
    const { jobStore, logger } = harness;
    expect(jobStore.releasedJobs).toEqual([
      expectStateRecord({ completedSteps: 1 }),
    ]);
    expect(jobStore.finishedJobs).toEqual([]);
    expect(JSON.stringify(logger.entries)).not.toContain(CLAIM_ID);
  });

  it("fails a job whose type has no handler", async () => {
    const { jobStore, run } = createRunClaimedJobHarness({ hasHandler: false });
    await run();
    expect(jobStore.finishedJobs).toEqual([
      expectFinishedRecord({
        status: "failed",
        errorCode: "unsupported_job_type",
      }),
    ]);
  });

  it("fails a job whose stored payload does not parse", async () => {
    const { jobStore, run } = createRunClaimedJobHarness({
      claimedJob: createTestClaimedJob({ payload: null }),
    });
    await run();
    expect(jobStore.finishedJobs).toEqual([
      expectFinishedRecord({ status: "failed", errorCode: "invalid_payload" }),
    ]);
  });

  it("gives up when the handler throws on the last attempt", async () => {
    const { jobStore, run } = createRunClaimedJobHarness({
      claimedJob: createTestClaimedJob({ job: { attemptCount: 3 } }),
      handlerRun: throwLookupError,
    });
    await run();
    expect(jobStore.finishedJobs).toEqual([
      expectFinishedRecord({ status: "failed", errorCode: "gave_up" }),
    ]);
  });

  it("leaves the job running without further heartbeats when the handler throws earlier", async () => {
    const { jobStore, run } = createRunClaimedJobHarness({
      handlerRun: throwLookupError,
    });
    await run();
    await vi.advanceTimersByTimeAsync(HEARTBEAT_INTERVAL_MS * 3);
    expect(jobStore.finishedJobs).toEqual([]);
    expect(jobStore.releasedJobs).toEqual([]);
    expect(jobStore.heartbeats).toEqual([]);
  });

  it("never logs an error's message", async () => {
    const { logger, run } = createRunClaimedJobHarness({
      handlerRun: throwLookupError,
    });
    await run();
    expect(JSON.stringify(logger.entries)).not.toContain("Fifth Avenue");
    expect(logger.entries).toContainEqual(expectErrorLogEntry("error"));
  });

  it("serializes periodic heartbeats and waits before reporting newer progress", async () => {
    const gate = Promise.withResolvers<void>();
    const { jobStore, run } = createRunClaimedJobHarness({
      handlerRun: async (context) => {
        await vi.advanceTimersByTimeAsync(HEARTBEAT_INTERVAL_MS * 2);
        const progressReport = context.reportProgress({ current: 2, total: 2 });
        gate.resolve();
        await progressReport;
        return { status: "succeeded", result: {} };
      },
    });
    const probe = trackSerializedHeartbeats({
      jobStore,
      blockCallIndex: 1,
      gate: gate.promise,
    });
    await run();
    expect(probe.maxActive).toBe(1);
    expect(probe.writes).toEqual(["0/0", "2/2"]);
  });

  it("serializes concurrent reportProgress calls while idle and behind a heartbeat", async () => {
    const gate = Promise.withResolvers<void>();
    const { jobStore, run } = createRunClaimedJobHarness({
      handlerRun: async (context) => {
        await Promise.all([
          context.reportProgress({ current: 1, total: 4 }),
          context.reportProgress({ current: 2, total: 4 }),
        ]);
        await vi.advanceTimersByTimeAsync(HEARTBEAT_INTERVAL_MS);
        const behindPeriodic = Promise.all([
          context.reportProgress({ current: 3, total: 4 }),
          context.reportProgress({ current: 4, total: 4 }),
        ]);
        gate.resolve();
        await behindPeriodic;
        return { status: "succeeded", result: {} };
      },
    });
    const probe = trackSerializedHeartbeats({
      jobStore,
      blockCallIndex: 3,
      gate: gate.promise,
    });
    await run();
    expect(probe.maxActive).toBe(1);
    expect(probe.writes).toEqual(["1/4", "2/4", "2/4", "4/4", "4/4"]);
  });

  it("releases immediately without running the handler when shutdown is already aborted", async () => {
    const handlerRun = vi.fn(async () => {
      return { status: "succeeded" as const, result: {} };
    });
    const { jobStore, shutdownController, run } = createRunClaimedJobHarness({
      claimedJob: createTestClaimedJob({ state: { completedSteps: 1 } }),
      handlerRun,
    });
    shutdownController.abort();
    await run();
    expect(handlerRun).not.toHaveBeenCalled();
    expect(jobStore.heartbeats).toEqual([]);
    expect(jobStore.releasedJobs).toEqual([
      expectStateRecord({ completedSteps: 1 }),
    ]);
    expect(jobStore.finishedJobs).toEqual([]);
  });

  it("logs a warning without the error message when a non-abort error is thrown during shutdown", async () => {
    const harness = createRunClaimedJobHarness({
      handlerRun: async (context) => {
        await context.saveState({ completedSteps: 1 });
        await waitForAbort(context.shutdownSignal);
        throw new Error("Save failed for 350 Fifth Avenue");
      },
    });
    await runAndAbort(harness);
    const { jobStore, logger } = harness;
    expect(jobStore.releasedJobs).toEqual([
      expectStateRecord({ completedSteps: 1 }),
    ]);
    expect(JSON.stringify(logger.entries)).not.toContain("Fifth Avenue");
    expect(logger.entries).toContainEqual(expectErrorLogEntry("warn"));
  });

  it("logs a warning without the error message and keeps running when a heartbeat throws", async () => {
    const { jobStore, logger, run } = createRunClaimedJobHarness();
    jobStore.heartbeat = async () => {
      throw new Error("Connection reset for 350 Fifth Avenue");
    };
    await run();
    expect(JSON.stringify(logger.entries)).not.toContain("Fifth Avenue");
    expect(logger.entries).toContainEqual(expectErrorLogEntry("warn"));
    expect(jobStore.finishedJobs).toEqual([
      expectFinishedRecord({
        status: "succeeded",
        result: { completedSteps: 2 },
      }),
    ]);
  });

  it("does not hang shutdown or log post-stop warnings when a heartbeat is stuck", async () => {
    const stuckHeartbeat = Promise.withResolvers<boolean>();
    const harness = createRunClaimedJobHarness({
      handlerRun: async (context) => {
        await waitForAbort(context.shutdownSignal);
        context.shutdownSignal.throwIfAborted();
        return { status: "succeeded", result: {} };
      },
    });
    harness.jobStore.heartbeat = async () => {
      return await stuckHeartbeat.promise;
    };
    await runAndAbort({ ...harness, delayMs: HEARTBEAT_INTERVAL_MS });
    stuckHeartbeat.reject(new Error("Socket closed for 350 Fifth Avenue"));
    await vi.advanceTimersByTimeAsync(0);
    const { jobStore, logger } = harness;
    expect(jobStore.releasedJobs).toEqual([expectStateRecord()]);
    expect(logger.entries).not.toContainEqual(
      expect.objectContaining({ level: "warn" }),
    );
  });

  it("binds a fresh geocodeStore per run without exposing claimId, supabaseAdminClient, or reconcile", async () => {
    const CLAIM_ID_B = "66666666-6666-4666-8666-666666666666";
    const boundClaims: string[] = [];
    const seenContextKeys: string[][] = [];
    const seenStoreCount: number[] = [];

    const runWithClaim = async (claimId: string) => {
      const { jobStore, logger, run } = createRunClaimedJobHarness({
        claimedJob: createTestClaimedJob({ claimId, job: { attemptCount: 1 } }),
        bindGeocodeRun: (bindOptions) => {
          boundClaims.push(bindOptions.claimId);
          return createStubGeocodeDatasetStore();
        },
        handlerRun: async (context) => {
          seenContextKeys.push(Object.keys(context));
          seenStoreCount.push(context.geocodeStore === undefined ? 0 : 1);
          await context.saveState({ completedSteps: 1 });
          return { status: "succeeded", result: { completedSteps: 1 } };
        },
      });
      await run();
      expect(jobStore.boundGeocodeRuns).toHaveLength(1);
      expect(jobStore.boundGeocodeRuns[0]?.claimId).toBe(claimId);
      expect(
        JSON.stringify(
          jobStore.savedStates.map((entry) => {
            return entry.state;
          }),
        ),
      ).not.toContain(claimId);
      expect(
        JSON.stringify(
          jobStore.finishedJobs.map((entry) => {
            return entry.outcome;
          }),
        ),
      ).not.toContain(claimId);
      expect(
        JSON.stringify(
          jobStore.releasedJobs.map((entry) => {
            return entry.state;
          }),
        ),
      ).not.toContain(claimId);
      expect(JSON.stringify(logger.entries)).not.toContain(claimId);
    };

    await runWithClaim(CLAIM_ID);
    await runWithClaim(CLAIM_ID_B);

    expect(boundClaims).toEqual([CLAIM_ID, CLAIM_ID_B]);
    expect(seenStoreCount).toEqual([1, 1]);
    seenContextKeys.forEach((keys) => {
      expect(keys).toContain("geocodeStore");
      expect(keys).not.toContain("claimId");
      expect(keys).not.toContain("supabaseAdminClient");
      expect(keys).not.toContain("reconcile");
      expect(keys).not.toContain("reconcileGeocodeSubmission");
    });
  });

  it.each(["return", "early_throw"] as const)(
    "aborts geocodeStore after handler %s so late calls reject without RPCs",
    async (exitMode) => {
      const fake = createFakeRpcClient(async () => {
        return {
          data: { kind: "ok", covered: [], submissions: [], lookupCount: 0 },
          error: undefined,
        };
      });
      const supabaseStore = createSupabaseJobStore({
        supabaseAdminClient: fake.client,
      });
      let retainedStore: GeocodeDatasetStore | undefined;
      const { jobStore, run } = createRunClaimedJobHarness({
        claimedJob: createTestClaimedJob({ job: { attemptCount: 1 } }),
        bindGeocodeRun: supabaseStore.bindGeocodeRun,
        handlerRun: async (context) => {
          retainedStore = context.geocodeStore;
          if (exitMode === "early_throw") {
            throw new Error("Transient lookup error");
          }
          return { status: "succeeded", result: {} };
        },
      });

      await run();

      expect(jobStore.boundGeocodeRuns[0]?.signal.aborted).toBe(true);
      await expect(retainedStore?.inspect()).rejects.toMatchObject({
        name: "GeocodeStoreError",
        code: "aborted",
      });
      expect(fake.calls).toEqual([]);
    },
  );
});
