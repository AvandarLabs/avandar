import { createTestClaimedJob } from "@job-server/testing/createTestClaimedJob";
import {
  CLAIM_ID,
  collectUnhandledRejections,
  createNestedCheckpointHandler,
  createRunClaimedJobHarness,
  createStubGeocodeDatasetStore,
  expectStateRecord,
  makeNestedCheckpointState,
  parseNestedCheckpointState,
  runAndAbort,
  UNRESPONSIVE_GRACE_MS,
  waitForAbort,
  type NestedCheckpointState,
} from "@job-server/workLoop/runClaimedJob/__tests__/runClaimedJob.fixtures";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const CLAIM_ID_B = "66666666-6666-4666-8666-666666666666";

describe("runClaimedJob checkpoint saves", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("serializes concurrent saveState calls in FIFO order and isolates caller mutations", async () => {
    const firstGate = Promise.withResolvers<void>();
    let activeSaves = 0;
    let maxActiveSaves = 0;
    const persistedSnapshots: unknown[] = [];

    const { jobStore, run } = createRunClaimedJobHarness({
      handlerRun: async (context) => {
        const firstState = { completedSteps: 1 };
        const secondState = { completedSteps: 2 };
        const firstSave = context.saveState(firstState);
        firstState.completedSteps = 91;
        const secondSave = context.saveState(secondState);
        secondState.completedSteps = 92;
        firstGate.resolve();
        await Promise.all([firstSave, secondSave]);
        return { status: "succeeded", result: { completedSteps: 2 } };
      },
    });
    jobStore.saveState = async ({ state }) => {
      activeSaves += 1;
      maxActiveSaves = Math.max(maxActiveSaves, activeSaves);
      try {
        if (persistedSnapshots.length === 0) {
          await firstGate.promise;
        }
        persistedSnapshots.push(structuredClone(state));
      } finally {
        activeSaves -= 1;
      }
    };

    await run();
    expect(maxActiveSaves).toBe(1);
    expect(persistedSnapshots).toEqual([
      { completedSteps: 1 },
      { completedSteps: 2 },
    ]);
  });

  it("runs a queued second saveState even when the first saveState rejects", async () => {
    const writes: unknown[] = [];
    let callCount = 0;
    const { jobStore, run } = createRunClaimedJobHarness({
      handlerRun: async (context) => {
        const first = context.saveState({ completedSteps: 1 }).catch(() => {
          return "failed";
        });
        const second = context.saveState({ completedSteps: 2 });
        expect(await first).toBe("failed");
        await second;
        return { status: "succeeded", result: { completedSteps: 2 } };
      },
    });
    jobStore.saveState = async ({ state }) => {
      callCount += 1;
      if (callCount === 1) {
        throw new Error("Transient first save failure");
      }
      writes.push(state);
    };

    await run();
    expect(writes).toEqual([{ completedSteps: 2 }]);
  });

  it("releases the latest intended state when a save commits then rejects during shutdown", async () => {
    const { jobStore, shutdownController, run } = createRunClaimedJobHarness({
      claimedJob: createTestClaimedJob({ state: { completedSteps: 0 } }),
      handlerRun: async (context) => {
        await context.saveState({ completedSteps: 1 });
        return { status: "succeeded", result: {} };
      },
    });
    jobStore.saveState = async ({ jobId, claimId, state }) => {
      // Simulate DB committing step 1 before the response drops on SIGTERM.
      jobStore.savedStates.push({ jobId, claimId, state });
      shutdownController.abort();
      throw new Error("Connection reset during SIGTERM");
    };

    await run();
    expect(jobStore.releasedJobs).toEqual([
      expectStateRecord({ completedSteps: 1 }),
    ]);
    expect(jobStore.finishedJobs).toEqual([]);
  });

  it("cannot affect a replacement claimant B when stale A releases after an ambiguous save", async () => {
    let activeClaimId = CLAIM_ID;
    let dbStatus = "running";
    let dbState: unknown = { completedSteps: 0 };

    const { jobStore, shutdownController, run } = createRunClaimedJobHarness({
      claimedJob: createTestClaimedJob({
        claimId: CLAIM_ID,
        state: { completedSteps: 0 },
      }),
      handlerRun: async (context) => {
        await context.saveState({ completedSteps: 1 });
        return { status: "succeeded", result: {} };
      },
    });
    jobStore.saveState = async ({ claimId, state }) => {
      if (claimId === activeClaimId) {
        dbState = state;
      }
      // Worker B reclaims the job and advances its state before A releases.
      activeClaimId = CLAIM_ID_B;
      dbStatus = "running";
      dbState = { completedSteps: 2 };
      shutdownController.abort();
      throw new Error("Save response lost");
    };
    jobStore.release = async ({ jobId, claimId, state }) => {
      jobStore.releasedJobs.push({ jobId, claimId, state });
      if (claimId === activeClaimId && dbStatus === "running") {
        dbStatus = "queued";
        dbState = state;
      }
    };

    await run();
    expect(jobStore.releasedJobs).toEqual([
      {
        jobId: expect.any(String),
        claimId: CLAIM_ID,
        state: { completedSteps: 1 },
      },
    ]);
    expect(activeClaimId).toBe(CLAIM_ID_B);
    expect(dbStatus).toBe("running");
    expect(dbState).toEqual({ completedSteps: 2 });
  });

  it("does not hang shutdown when saveState never settles and ignores late rejection", async () => {
    const hungSave = Promise.withResolvers<void>();
    const { jobStore, shutdownController, run } = createRunClaimedJobHarness({
      claimedJob: createTestClaimedJob({ state: { completedSteps: 0 } }),
      handlerRun: async (context) => {
        await context.saveState({ completedSteps: 1 });
        return { status: "succeeded", result: {} };
      },
    });
    jobStore.saveState = async () => {
      return await hungSave.promise;
    };

    const rejections = await collectUnhandledRejections(async () => {
      const running = run();
      await vi.advanceTimersByTimeAsync(0);
      shutdownController.abort();
      await vi.advanceTimersByTimeAsync(UNRESPONSIVE_GRACE_MS);
      await running;
      hungSave.reject(new Error("Late hung save failure"));
      await vi.advanceTimersByTimeAsync(0);
    });

    expect(rejections).toEqual([]);
    expect(jobStore.releasedJobs).toEqual([
      expectStateRecord({ completedSteps: 1 }),
    ]);
  });

  it("skips a queued second saveState RPC after shutdown abort, releases latest snapshot, and logs no warning", async () => {
    const firstSaveGate = Promise.withResolvers<void>();
    const savedCalls: unknown[] = [];
    const { jobStore, logger, shutdownController, run } =
      createRunClaimedJobHarness({
        claimedJob: createTestClaimedJob({ state: { completedSteps: 0 } }),
        handlerRun: async (context) => {
          const first = context.saveState({ completedSteps: 1 });
          const second = context.saveState({ completedSteps: 2 });
          await first;
          await second;
          return { status: "succeeded", result: {} };
        },
      });
    jobStore.saveState = async ({ state }) => {
      savedCalls.push(state);
      await firstSaveGate.promise;
    };

    const running = run();
    await vi.advanceTimersByTimeAsync(0);
    shutdownController.abort();
    firstSaveGate.resolve();
    await running;

    expect(savedCalls).toEqual([{ completedSteps: 1 }]);
    expect(jobStore.releasedJobs).toEqual([
      expectStateRecord({ completedSteps: 2 }),
    ]);
    expect(logger.entries).not.toContainEqual(
      expect.objectContaining({ level: "warn" }),
    );
  });

  it("skips post-SIGTERM saveState RPCs, retains the snapshot for release, and logs no warning", async () => {
    const savedCalls: unknown[] = [];
    const { jobStore, logger, shutdownController, run } =
      createRunClaimedJobHarness({
        claimedJob: createTestClaimedJob({ state: { completedSteps: 0 } }),
        handlerRun: async (context) => {
          await waitForAbort(context.shutdownSignal);
          await context.saveState({ completedSteps: 3 });
          return { status: "succeeded", result: {} };
        },
      });
    jobStore.saveState = async ({ state }) => {
      savedCalls.push(state);
    };

    const running = run();
    await vi.advanceTimersByTimeAsync(0);
    shutdownController.abort();
    await running;

    expect(savedCalls).toEqual([]);
    expect(jobStore.releasedJobs).toEqual([
      expectStateRecord({ completedSteps: 3 }),
    ]);
    expect(logger.entries).not.toContainEqual(
      expect.objectContaining({ level: "warn" }),
    );
  });

  it("suppresses non-abort shutdown warning when an in-flight saveState rejects with aborted", async () => {
    const { jobStore, logger, shutdownController, run } =
      createRunClaimedJobHarness({
        claimedJob: createTestClaimedJob({ state: { completedSteps: 0 } }),
        handlerRun: async (context) => {
          await context.saveState({ completedSteps: 1 });
          return { status: "succeeded", result: {} };
        },
      });
    jobStore.saveState = ({ signal }) => {
      return new Promise((_resolve, reject) => {
        signal?.addEventListener(
          "abort",
          () => {
            reject(
              Object.assign(new Error("Saving job state failed."), {
                code: "aborted",
              }),
            );
          },
          { once: true },
        );
      });
    };

    const running = run();
    await vi.advanceTimersByTimeAsync(0);
    shutdownController.abort();
    await running;

    expect(jobStore.releasedJobs).toEqual([
      expectStateRecord({ completedSteps: 1 }),
    ]);
    expect(logger.entries).not.toContainEqual(
      expect.objectContaining({ level: "warn" }),
    );
  });

  it("releases original nested state when an identity parseState handler mutates state in place without saveState", async () => {
    const harness = createRunClaimedJobHarness({
      claimedJob: createTestClaimedJob({ state: makeNestedCheckpointState() }),
      handler: createNestedCheckpointHandler({
        onRun: (context) => {
          context.state.cursor.page = 99;
          context.state.seenIds.push("row-2");
        },
      }),
    });

    await runAndAbort(harness);
    expect(harness.jobStore.releasedJobs).toEqual([
      expectStateRecord(makeNestedCheckpointState()),
    ]);
  });

  it("releases original nested state when parseState and run mutate nested properties without saveState", async () => {
    const harness = createRunClaimedJobHarness({
      claimedJob: createTestClaimedJob({ state: makeNestedCheckpointState() }),
      handler: createNestedCheckpointHandler({
        parseState: (raw) => {
          const parsed = parseNestedCheckpointState(raw);
          parsed.cursor.page = 50;
          parsed.seenIds.push("parsed");
          return parsed;
        },
        onRun: (context) => {
          context.state.cursor.page = 99;
          context.state.seenIds.push("run");
        },
      }),
    });

    await runAndAbort(harness);
    expect(harness.jobStore.releasedJobs).toEqual([
      expectStateRecord(makeNestedCheckpointState()),
    ]);
  });

  it("releases the latest saved snapshot after an identity parser handler mutates initial state and calls saveState", async () => {
    const nextSnapshot: NestedCheckpointState = {
      cursor: { page: 2 },
      seenIds: ["row-1", "row-2"],
    };
    const harness = createRunClaimedJobHarness({
      claimedJob: createTestClaimedJob({ state: makeNestedCheckpointState() }),
      handler: createNestedCheckpointHandler({
        parseState: (raw) => {
          const parsed = parseNestedCheckpointState(raw);
          parsed.cursor.page = 50;
          return parsed;
        },
        onRun: async (context) => {
          context.state.cursor.page = 99;
          context.state.seenIds.push("unpersisted");
          await context.saveState(nextSnapshot);
          nextSnapshot.cursor.page = 777;
        },
      }),
    });

    await runAndAbort(harness);
    expect(harness.jobStore.releasedJobs).toEqual([
      expectStateRecord({ cursor: { page: 2 }, seenIds: ["row-1", "row-2"] }),
    ]);
  });

  it("skips finish and release when saveState is a stale no-op after a heartbeat throw and scoped store reports lost", async () => {
    const observed = { progress: false, kind: "", aborted: false };
    const { jobStore, run } = createRunClaimedJobHarness({
      bindGeocodeRun: ({ onLost }) => {
        return createStubGeocodeDatasetStore({
          reserve: async () => {
            onLost();
            return { kind: "lost" };
          },
        });
      },
      handlerRun: async (context) => {
        observed.progress = await context.reportProgress({
          current: 1,
          total: 2,
        });
        await context.saveState({ completedSteps: 1 });
        const reserved = await context.geocodeStore?.reserve({
          level: 0,
          textRefs: [0],
          dailyCeiling: 2400,
        });
        observed.kind = reserved?.kind ?? "";
        observed.aborted = context.shutdownSignal.aborted;
        await context.saveState({ completedSteps: 2 });
        return { status: "succeeded", result: { completedSteps: 2 } };
      },
    });
    jobStore.heartbeat = async () => {
      throw new Error("Heartbeat reset");
    };
    jobStore.saveState = async () => {};
    await run();
    expect(observed).toEqual({ progress: true, kind: "lost", aborted: true });
    expect(jobStore.finishedJobs).toEqual([]);
    expect(jobStore.releasedJobs).toEqual([]);
  });
});
