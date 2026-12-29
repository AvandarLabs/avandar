import { createTestClaimedJob } from "@job-server/testing/createTestClaimedJob";
import {
  CLAIM_ID,
  collectUnhandledRejections,
  createRunClaimedJobHarness,
  createStubGeocodeDatasetStore,
  expectFinishedRecord,
  expectStateRecord,
  HEARTBEAT_INTERVAL_MS,
  INACTIVITY_TIMEOUT_MS,
  UNRESPONSIVE_GRACE_MS,
  waitForGate,
} from "@job-server/workLoop/runClaimedJob/__tests__/runClaimedJob.fixtures";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { JobHandlerContext } from "@job-server/jobHandlers/JobHandler.types";
import type {
  NoopPayload,
  NoopState,
} from "@job-server/testing/createNoopJobHandler";

const TWENTY_MINUTES_MS = 20 * 60 * 1_000;

describe("runClaimedJob inactivity and ownership loss", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("aborts a hung handler after 35 minutes despite periodic heartbeats, bounds grace, and ignores late callbacks and rejections", async () => {
    const neverSettles = Promise.withResolvers<never>();
    let capturedContext: JobHandlerContext<NoopPayload, NoopState> | undefined;
    const { jobStore, logger, run } = createRunClaimedJobHarness({
      handlerRun: async (context) => {
        capturedContext = context;
        return await neverSettles.promise;
      },
    });
    const rejections = await collectUnhandledRejections(async () => {
      const running = run();
      await vi.advanceTimersByTimeAsync(INACTIVITY_TIMEOUT_MS - 1);
      expect(capturedContext?.shutdownSignal.aborted).toBe(false);
      expect(jobStore.heartbeats.length).toBeGreaterThan(100);

      await vi.advanceTimersByTimeAsync(1);
      expect(capturedContext?.shutdownSignal.aborted).toBe(true);
      const heartbeatsAtTimeout = jobStore.heartbeats.length;

      await vi.advanceTimersByTimeAsync(UNRESPONSIVE_GRACE_MS);
      await running;
      expect(vi.getTimerCount()).toBe(0);

      await expect(
        capturedContext?.reportProgress({ current: 1, total: 2 }),
      ).resolves.toBe(false);
      await capturedContext?.saveState({ completedSteps: 99 });
      neverSettles.reject(new Error("Late rejection from hung handler"));
      await vi.advanceTimersByTimeAsync(HEARTBEAT_INTERVAL_MS * 3);
      expect(jobStore.heartbeats).toHaveLength(heartbeatsAtTimeout);
      expect(jobStore.savedStates).toEqual([]);
    });

    expect(rejections).toEqual([]);
    expect(jobStore.finishedJobs).toEqual([]);
    expect(jobStore.releasedJobs).toEqual([]);
    expect(logger.entries).toContainEqual(
      expect.objectContaining({
        level: "error",
        details: expect.objectContaining({
          attemptCount: 1,
          reason: "inactivity_timeout",
        }),
      }),
    );
    expect(JSON.stringify(logger.entries)).not.toContain(CLAIM_ID);
  });

  it("finishes with gave_up when inactivity times out on the final attempt", async () => {
    const { jobStore, run } = createRunClaimedJobHarness({
      claimedJob: createTestClaimedJob({ job: { attemptCount: 3 } }),
      handlerRun: async () => {
        return await new Promise(() => {});
      },
    });
    const running = run();
    await vi.advanceTimersByTimeAsync(
      INACTIVITY_TIMEOUT_MS + UNRESPONSIVE_GRACE_MS,
    );
    await running;
    expect(jobStore.finishedJobs).toEqual([
      expectFinishedRecord({ status: "failed", errorCode: "gave_up" }),
    ]);
    expect(jobStore.releasedJobs).toEqual([]);
  });

  it("does not reset inactivity when reportProgress or saveState fails", async () => {
    let capturedSignal: AbortSignal | undefined;
    const { jobStore, run } = createRunClaimedJobHarness({
      handlerRun: async (context) => {
        capturedSignal = context.shutdownSignal;
        await new Promise<void>((resolve) => {
          setTimeout(resolve, TWENTY_MINUTES_MS);
        });
        const ok = await context.reportProgress({ current: 1, total: 10 });
        expect(ok).toBe(true);
        await context.saveState({ completedSteps: 1 }).catch(() => {});
        return await new Promise(() => {});
      },
    });
    jobStore.heartbeat = async () => {
      throw new Error("Transient heartbeat error");
    };
    jobStore.saveState = async () => {
      throw new Error("Transient save error");
    };

    const running = run();
    await vi.advanceTimersByTimeAsync(INACTIVITY_TIMEOUT_MS - 1);
    expect(capturedSignal?.aborted).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(capturedSignal?.aborted).toBe(true);
    await vi.advanceTimersByTimeAsync(UNRESPONSIVE_GRACE_MS);
    await running;
    expect(jobStore.finishedJobs).toEqual([]);
    expect(jobStore.releasedJobs).toEqual([]);
  });

  it("runs past 35 minutes when reportProgress succeeds even with unchanged counts", async () => {
    const { jobStore, run } = createRunClaimedJobHarness({
      handlerRun: async (context) => {
        const waits = [1, 2, 3, 4];
        await waits.reduce(async (chain) => {
          await chain;
          await new Promise<void>((resolve) => {
            setTimeout(resolve, TWENTY_MINUTES_MS);
          });
          const isStillRunning = await context.reportProgress({
            current: 0,
            total: 10,
          });
          expect(isStillRunning).toBe(true);
        }, Promise.resolve());
        await new Promise<void>((resolve) => {
          setTimeout(resolve, 10 * 60 * 1_000);
        });
        return { status: "succeeded", result: { completedSteps: 2 } };
      },
    });

    const running = run();
    await vi.advanceTimersByTimeAsync(90 * 60 * 1_000);
    await running;
    expect(jobStore.finishedJobs).toEqual([
      expectFinishedRecord({
        status: "succeeded",
        result: { completedSteps: 2 },
      }),
    ]);
  });

  it("runs past 35 minutes when saveState succeeds periodically", async () => {
    const { jobStore, run } = createRunClaimedJobHarness({
      handlerRun: async (context) => {
        const steps = [1, 2, 3, 4];
        await steps.reduce(async (chain, step) => {
          await chain;
          await new Promise<void>((resolve) => {
            setTimeout(resolve, TWENTY_MINUTES_MS);
          });
          await context.saveState({ completedSteps: step });
        }, Promise.resolve());
        await new Promise<void>((resolve) => {
          setTimeout(resolve, 10 * 60 * 1_000);
        });
        return { status: "succeeded", result: { completedSteps: 4 } };
      },
    });

    const running = run();
    await vi.advanceTimersByTimeAsync(90 * 60 * 1_000);
    await running;
    expect(jobStore.finishedJobs).toEqual([
      expectFinishedRecord({
        status: "succeeded",
        result: { completedSteps: 4 },
      }),
    ]);
  });

  it("aborts immediately on a false periodic heartbeat, bounds grace, leaves DB state alone, and ignores late rejections", async () => {
    const neverSettles = Promise.withResolvers<never>();
    let capturedContext: JobHandlerContext<NoopPayload, NoopState> | undefined;
    const { jobStore, run } = createRunClaimedJobHarness({
      handlerRun: async (context) => {
        capturedContext = context;
        return await neverSettles.promise;
      },
    });
    jobStore.isJobStillRunning = false;

    const rejections = await collectUnhandledRejections(async () => {
      const running = run();
      await vi.advanceTimersByTimeAsync(HEARTBEAT_INTERVAL_MS);
      expect(capturedContext?.shutdownSignal.aborted).toBe(true);
      await vi.advanceTimersByTimeAsync(UNRESPONSIVE_GRACE_MS);
      await running;
      expect(vi.getTimerCount()).toBe(0);
      await expect(
        capturedContext?.reportProgress({ current: 1, total: 2 }),
      ).resolves.toBe(false);
      await capturedContext?.saveState({ completedSteps: 1 });
      neverSettles.reject(new Error("Late rejection after ownership loss"));
      await vi.advanceTimersByTimeAsync(HEARTBEAT_INTERVAL_MS * 3);
    });

    expect(rejections).toEqual([]);
    expect(jobStore.heartbeats).toHaveLength(1);
    expect(jobStore.savedStates).toEqual([]);
    expect(jobStore.finishedJobs).toEqual([]);
    expect(jobStore.releasedJobs).toEqual([]);
  });

  it("leaves DB state alone when reportProgress hits a cancelled or reclaimed job", async () => {
    const { jobStore, run } = createRunClaimedJobHarness();
    jobStore.isJobStillRunning = false;
    await run();
    expect(jobStore.savedStates).toEqual([]);
    expect(jobStore.finishedJobs).toEqual([]);
    expect(jobStore.releasedJobs).toEqual([]);
  });

  it("observes ownership loss from an in-flight heartbeat before settling without calling finish", async () => {
    const inFlightHeartbeat = Promise.withResolvers<boolean>();
    const handlerCanFinish = Promise.withResolvers<void>();
    const { jobStore, run } = createRunClaimedJobHarness({
      handlerRun: waitForGate(handlerCanFinish.promise),
    });
    jobStore.heartbeat = async () => {
      return await inFlightHeartbeat.promise;
    };
    const running = run();
    await vi.advanceTimersByTimeAsync(HEARTBEAT_INTERVAL_MS);
    handlerCanFinish.resolve();
    await vi.advanceTimersByTimeAsync(0);
    expect(jobStore.finishedJobs).toEqual([]);
    inFlightHeartbeat.resolve(false);
    await running;
    expect(jobStore.finishedJobs).toEqual([]);
    expect(jobStore.releasedJobs).toEqual([]);
  });

  it("releases an unresponsive handler on shutdown without counting an attempt even if grace crosses 35 minutes", async () => {
    const { jobStore, shutdownController, run } = createRunClaimedJobHarness({
      claimedJob: createTestClaimedJob({ state: { completedSteps: 2 } }),
      handlerRun: async () => {
        return await new Promise(() => {});
      },
    });
    const running = run();
    await vi.advanceTimersByTimeAsync(INACTIVITY_TIMEOUT_MS - 1_000);
    shutdownController.abort();
    await vi.advanceTimersByTimeAsync(UNRESPONSIVE_GRACE_MS);
    await running;
    expect(jobStore.releasedJobs).toEqual([
      expectStateRecord({ completedSteps: 2 }),
    ]);
    expect(jobStore.finishedJobs).toEqual([]);
  });

  it("charges inactivity to retry budget when inactivity fires before shutdown starts", async () => {
    const { jobStore, shutdownController, run } = createRunClaimedJobHarness({
      claimedJob: createTestClaimedJob({ job: { attemptCount: 3 } }),
      handlerRun: async () => {
        return await new Promise(() => {});
      },
    });
    const running = run();
    await vi.advanceTimersByTimeAsync(INACTIVITY_TIMEOUT_MS);
    shutdownController.abort();
    await vi.advanceTimersByTimeAsync(UNRESPONSIVE_GRACE_MS);
    await running;
    expect(jobStore.finishedJobs).toEqual([
      expectFinishedRecord({ status: "failed", errorCode: "gave_up" }),
    ]);
    expect(jobStore.releasedJobs).toEqual([]);
  });

  it("does not reset inactivity while a pending reportProgress or saveState never resolves", async () => {
    const hungProgress = Promise.withResolvers<boolean>();
    const hungSave = Promise.withResolvers<void>();
    let capturedSignal: AbortSignal | undefined;
    let progressResult: boolean | undefined;

    const { jobStore, run } = createRunClaimedJobHarness({
      inactivityTimeoutMs: 60_000,
      unresponsiveGraceMs: 1_000,
      handlerRun: async (context) => {
        capturedSignal = context.shutdownSignal;
        await new Promise<void>((resolve) => {
          setTimeout(resolve, 30_000);
        });
        void context.saveState({ completedSteps: 1 });
        progressResult = await context.reportProgress({
          current: 1,
          total: 10,
        });
        return { status: "succeeded", result: {} };
      },
    });
    jobStore.heartbeat = async () => {
      return await hungProgress.promise;
    };
    jobStore.saveState = async () => {
      return await hungSave.promise;
    };

    const running = run();
    await vi.advanceTimersByTimeAsync(59_999);
    expect(capturedSignal?.aborted).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    await running;

    expect(capturedSignal?.aborted).toBe(true);
    expect(progressResult).toBe(false);
    expect(jobStore.finishedJobs).toEqual([]);
    expect(jobStore.releasedJobs).toEqual([]);
  });

  it("latches ownership loss, stops timers, and aborts shutdownSignal when a scoped store call reports lost after a heartbeat throw", async () => {
    let progressAfterThrow: boolean | undefined;
    let abortedBeforeReturn: boolean | undefined;
    let progressAfterLoss: boolean | undefined;
    let inspectedKind: string | undefined;
    let onLostCallback: (() => void) | undefined;
    const { jobStore, run } = createRunClaimedJobHarness({
      bindGeocodeRun: (bindOptions) => {
        onLostCallback = bindOptions.onLost;
        return createStubGeocodeDatasetStore({
          inspect: async () => {
            bindOptions.onLost();
            return { kind: "lost" };
          },
        });
      },
      handlerRun: async (context) => {
        progressAfterThrow = await context.reportProgress({
          current: 1,
          total: 5,
        });
        await context.saveState({ completedSteps: 1 });
        const outcome = await context.geocodeStore?.inspect();
        inspectedKind = outcome?.kind;
        abortedBeforeReturn = context.shutdownSignal.aborted;
        progressAfterLoss = await context.reportProgress({
          current: 2,
          total: 5,
        });
        return { status: "succeeded", result: { completedSteps: 2 } };
      },
    });
    jobStore.heartbeat = async () => {
      throw new Error("Heartbeat transport error");
    };

    await run();
    onLostCallback?.();
    await vi.advanceTimersByTimeAsync(HEARTBEAT_INTERVAL_MS * 3);

    expect(progressAfterThrow).toBe(true);
    expect(inspectedKind).toBe("lost");
    expect(abortedBeforeReturn).toBe(true);
    expect(progressAfterLoss).toBe(false);
    expect(vi.getTimerCount()).toBe(0);
    expect(jobStore.finishedJobs).toEqual([]);
    expect(jobStore.releasedJobs).toEqual([]);
  });
});
