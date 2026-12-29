import {
  BASE_TIME_MS,
  collectUnhandledRejections,
  createFakePollHarness,
  DEFAULT_TEXTS,
  makeFoundResult,
  THIRTY_MINUTES_MS,
} from "@job-server/jobHandlers/geocodeDataset/pollGeocodeBatch/__tests__/pollGeocodeBatch.fixtures";
/**
 * Behavioral tests for `pollGeocodeBatch` single original deadline enforcement,
 * sleep clamping, stalled-operation bounds, and delayed-response rejection.
 */
import { armGeocodePollDeadlineTimer } from "@job-server/jobHandlers/geocodeDataset/pollGeocodeBatch/pollGeocodeBatchHelpers";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { GeocodeLookupResult } from "$/utils/geocoding/geocodeResolution.types";

describe("pollGeocodeBatch deadline enforcement and stalled operations", () => {
  afterEach(() => {
    vi.clearAllTimers();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("stops at minute 30 across pending polls, clamps the final sleep, and never aborts shutdownSignal", async () => {
    const readTimestamps: number[] = [];
    const harness = createFakePollHarness({
      readBatch: async () => {
        readTimestamps.push(harness.getNowMs());
        return undefined;
      },
    });

    const outcome = await harness.run();

    expect(outcome).toEqual({
      kind: "failed",
      reason: "provider_unavailable",
    });
    expect(harness.waits.slice(0, 6)).toEqual([
      5000, 10000, 20000, 40000, 60000, 60000,
    ]);
    expect(harness.waits.at(-1)).toBe(45_000);
    expect(harness.getNowMs()).toBe(BASE_TIME_MS + THIRTY_MINUTES_MS);
    expect(
      readTimestamps.every((timestamp) => {
        return timestamp < BASE_TIME_MS + THIRTY_MINUTES_MS;
      }),
    ).toBe(true);
    expect(harness.shutdownController.signal.aborted).toBe(false);
  });

  it("enforces remaining wall time on resume without granting a second 30-minute window", async () => {
    const harness = createFakePollHarness({
      initialNowMs: BASE_TIME_MS + THIRTY_MINUTES_MS - 12_000,
      readBatch: async () => {
        return undefined;
      },
    });

    const outcome = await harness.run();

    expect(outcome).toEqual({
      kind: "failed",
      reason: "provider_unavailable",
    });
    expect(harness.waits).toEqual([5000, 7000]);
    expect(harness.readBatch).toHaveBeenCalledTimes(2);
    expect(harness.getNowMs()).toBe(BASE_TIME_MS + THIRTY_MINUTES_MS);
    expect(harness.shutdownController.signal.aborted).toBe(false);
  });

  it.each([
    ["invalid deadline string", { deadlineAt: "not-a-timestamp" }],
    ["empty deadline string", { deadlineAt: "" }],
    [
      "already expired deadline",
      { deadlineAt: new Date(BASE_TIME_MS).toISOString() },
    ],
    ["past deadline", { deadlineAt: new Date(BASE_TIME_MS - 1).toISOString() }],
    ["empty batch texts", { texts: [] }],
    ["duplicate batch texts", { texts: ["Lima", "Lima"] }],
    ["blank batch text", { texts: ["   "] }],
    ["blank batchId", { batchId: "  " }],
  ])(
    "fails closed as provider_unavailable with zero calls for %s",
    async (_label, batchOverrides) => {
      const harness = createFakePollHarness({ batch: batchOverrides });

      const outcome = await harness.run();

      expect(outcome).toEqual({
        kind: "failed",
        reason: "provider_unavailable",
      });
      expect(harness.checkStillRunning).not.toHaveBeenCalled();
      expect(harness.inspect).not.toHaveBeenCalled();
      expect(harness.readBatch).not.toHaveBeenCalled();
      expect(harness.sleep).not.toHaveBeenCalled();
    },
  );

  it("rejects a delayed ready response that arrives at or after the deadline", async () => {
    const harness = createFakePollHarness({
      initialNowMs: BASE_TIME_MS + THIRTY_MINUTES_MS - 100,
      readBatch: async () => {
        harness.advanceNowMs(100);
        return DEFAULT_TEXTS.map(makeFoundResult);
      },
    });

    const outcome = await harness.run();

    expect(outcome).toEqual({
      kind: "failed",
      reason: "provider_unavailable",
    });
    expect(harness.readBatch).toHaveBeenCalledTimes(1);
    expect(harness.checkStillRunning).toHaveBeenCalledTimes(1);
    expect(harness.shutdownController.signal.aborted).toBe(false);
  });

  it("clamps a stalled checkStillRunning to the remaining deadline without unhandled rejections", async () => {
    const stalledProgress = Promise.withResolvers<boolean>();
    const harness = createFakePollHarness({
      batch: { deadlineAt: new Date(BASE_TIME_MS + 25).toISOString() },
      checkStillRunning: () => {
        return stalledProgress.promise;
      },
    });

    let outcome: unknown;
    const unhandled = await collectUnhandledRejections(async () => {
      outcome = await harness.run();
      stalledProgress.reject(new Error("late progress error"));
    });

    expect(outcome).toEqual({
      kind: "failed",
      reason: "provider_unavailable",
    });
    expect(unhandled).toEqual([]);
    expect(harness.inspect).not.toHaveBeenCalled();
    expect(harness.readBatch).not.toHaveBeenCalled();
    expect(harness.shutdownController.signal.aborted).toBe(false);
  });

  it("clamps a stalled store.inspect RPC to the remaining deadline without unhandled rejections", async () => {
    const stalledInspect = Promise.withResolvers<never>();
    const harness = createFakePollHarness({
      batch: { deadlineAt: new Date(BASE_TIME_MS + 25).toISOString() },
      inspect: () => {
        return stalledInspect.promise;
      },
    });

    let outcome: unknown;
    const unhandled = await collectUnhandledRejections(async () => {
      outcome = await harness.run();
      stalledInspect.reject(new Error("late inspect error"));
    });

    expect(outcome).toEqual({
      kind: "failed",
      reason: "provider_unavailable",
    });
    expect(unhandled).toEqual([]);
    expect(harness.readBatch).not.toHaveBeenCalled();
    expect(harness.shutdownController.signal.aborted).toBe(false);
  });

  it("clamps a stalled provider.readBatch to the remaining deadline and ignores late ready resolution", async () => {
    const stalledRead = Promise.withResolvers<GeocodeLookupResult[]>();
    let observedSignal: AbortSignal | undefined;
    const harness = createFakePollHarness({
      batch: { deadlineAt: new Date(BASE_TIME_MS + 25).toISOString() },
      readBatch: ({ signal }) => {
        observedSignal = signal;
        return stalledRead.promise;
      },
    });

    let outcome: unknown;
    const unhandled = await collectUnhandledRejections(async () => {
      outcome = await harness.run();
      stalledRead.resolve(DEFAULT_TEXTS.map(makeFoundResult));
    });

    expect(outcome).toEqual({
      kind: "failed",
      reason: "provider_unavailable",
    });
    expect(observedSignal?.aborted).toBe(true);
    expect(unhandled).toEqual([]);
    expect(harness.claimReadRetry).not.toHaveBeenCalled();
    expect(harness.shutdownController.signal.aborted).toBe(false);
  });

  it("clamps a stalled store.claimReadRetry to the remaining deadline without aborting shutdownSignal", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(BASE_TIME_MS);
    const harness = createFakePollHarness({
      batch: { deadlineAt: new Date(BASE_TIME_MS + 500).toISOString() },
      now: () => {
        return Date.now();
      },
      readBatch: async () => {
        throw new Error("read failed");
      },
      claimReadRetry: () => {
        return new Promise(() => {});
      },
    });

    const outcomePromise = harness.run();
    await vi.advanceTimersByTimeAsync(500);

    await expect(outcomePromise).resolves.toEqual({
      kind: "failed",
      reason: "provider_unavailable",
    });
    expect(vi.getTimerCount()).toBe(0);
    expect(harness.shutdownController.signal.aborted).toBe(false);
  });

  it("clamps a non-cooperative sleep to the remaining deadline without aborting shutdownSignal", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(BASE_TIME_MS);
    const harness = createFakePollHarness({
      batch: { deadlineAt: new Date(BASE_TIME_MS + 1_000).toISOString() },
      now: () => {
        return Date.now();
      },
      readBatch: async () => {
        return undefined;
      },
      sleep: () => {
        return new Promise(() => {});
      },
    });

    const outcomePromise = harness.run();
    await vi.advanceTimersByTimeAsync(1_000);

    await expect(outcomePromise).resolves.toEqual({
      kind: "failed",
      reason: "provider_unavailable",
    });
    expect(vi.getTimerCount()).toBe(0);
    expect(harness.shutdownController.signal.aborted).toBe(false);
  });

  it("returns ready without premature expiry when deadlineAt exceeds the 32-bit setTimeout limit", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(BASE_TIME_MS);
    const farFutureDeadline = new Date(
      BASE_TIME_MS + 3_000_000_000,
    ).toISOString();
    const harness = createFakePollHarness({
      batch: { deadlineAt: farFutureDeadline },
      now: () => {
        return Date.now();
      },
      readBatch: async () => {
        return DEFAULT_TEXTS.map(makeFoundResult);
      },
    });

    const outcome = await harness.run();

    expect(outcome).toEqual({
      kind: "ready",
      results: DEFAULT_TEXTS.map(makeFoundResult),
    });
    expect(vi.getTimerCount()).toBe(0);
  });

  it("never begins an operation after now() ticks onto deadlineMs between consecutive reads", async () => {
    const deadlineMs = BASE_TIME_MS + 10;
    let currentMs = deadlineMs - 2;
    let lastSampledMs = currentMs;
    const sampledAtStart: number[] = [];
    const harness = createFakePollHarness({
      batch: { deadlineAt: new Date(deadlineMs).toISOString() },
      now: () => {
        lastSampledMs = currentMs;
        currentMs += 1;
        return lastSampledMs;
      },
      checkStillRunning: async () => {
        sampledAtStart.push(lastSampledMs);
        return true;
      },
    });

    const outcome = await harness.run();

    expect(outcome).toEqual({
      kind: "failed",
      reason: "provider_unavailable",
    });
    expect(sampledAtStart).toEqual([deadlineMs - 1]);
    expect(harness.inspect).not.toHaveBeenCalled();
    expect(harness.readBatch).not.toHaveBeenCalled();
  });

  it("samples remaining budget once before sleep so sleep never starts with non-positive or stale milliseconds", async () => {
    const deadlineMs = BASE_TIME_MS + 100;
    let progressCalls = 0;
    let sleepPhaseNow = deadlineMs - 5;
    let lastSampledMs = BASE_TIME_MS;
    const sleepObservations: Array<{
      milliseconds: number;
      lastSampledMs: number;
    }> = [];
    const harness = createFakePollHarness({
      batch: { deadlineAt: new Date(deadlineMs).toISOString() },
      now: () => {
        if (progressCalls < 2) {
          lastSampledMs = BASE_TIME_MS;
          return lastSampledMs;
        }
        lastSampledMs = sleepPhaseNow;
        sleepPhaseNow += 2;
        return lastSampledMs;
      },
      checkStillRunning: async () => {
        progressCalls += 1;
        return true;
      },
      readBatch: async () => {
        return undefined;
      },
      sleep: async ({ milliseconds }) => {
        sleepObservations.push({ milliseconds, lastSampledMs });
        sleepPhaseNow = deadlineMs;
      },
    });

    const outcome = await harness.run();

    expect(outcome).toEqual({
      kind: "failed",
      reason: "provider_unavailable",
    });
    expect(sleepObservations).toEqual([
      { milliseconds: 3, lastSampledMs: deadlineMs - 3 },
    ]);
  });

  it("clamps retry backoff sleep to remaining deadline and skips the retry GET when the deadline expires", async () => {
    const harness = createFakePollHarness({
      initialNowMs: BASE_TIME_MS + THIRTY_MINUTES_MS - 3_000,
      readBatch: async () => {
        throw new Error("transient read error");
      },
    });

    const outcome = await harness.run();

    expect(outcome).toEqual({
      kind: "failed",
      reason: "provider_unavailable",
    });
    expect(harness.claimReadRetry).toHaveBeenCalledTimes(1);
    expect(harness.waits).toEqual([3_000]);
    expect(harness.readBatch).toHaveBeenCalledTimes(1);
    expect(harness.getNowMs()).toBe(BASE_TIME_MS + THIRTY_MINUTES_MS);
  });

  it.each([0, -1, Number.NaN, Number.POSITIVE_INFINITY])(
    "aborts pollDeadlineController synchronously with zero timers when armGeocodePollDeadlineTimer receives %s",
    (remainingMs) => {
      vi.useFakeTimers();
      const pollDeadlineController = new AbortController();

      const cleanup = armGeocodePollDeadlineTimer({
        remainingMs,
        deadlineMs: BASE_TIME_MS + 1_000,
        now: () => {
          return BASE_TIME_MS;
        },
        pollDeadlineController,
      });

      expect(pollDeadlineController.signal.aborted).toBe(true);
      expect(vi.getTimerCount()).toBe(0);
      cleanup();
    },
  );
});
