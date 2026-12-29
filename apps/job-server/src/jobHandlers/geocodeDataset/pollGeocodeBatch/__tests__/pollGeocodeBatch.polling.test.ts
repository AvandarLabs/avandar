import { createGeocodeBatchProviderError } from "@job-server/jobHandlers/geocodeDataset/GeocodeBatchProvider.types";
/**
 * Behavioral tests for `pollGeocodeBatch` normal polling, exponential backoff,
 * and durable read retry handling.
 */
import {
  BATCH_ID,
  createFakePollHarness,
  DEFAULT_TEXTS,
  makeFoundResult,
  makeNotFoundResult,
  SUBMISSION_ID,
} from "@job-server/jobHandlers/geocodeDataset/pollGeocodeBatch/__tests__/pollGeocodeBatch.fixtures";
import { describe, expect, it } from "vitest";

describe("pollGeocodeBatch polling, backoff, and durable read retry", () => {
  it("returns ready immediately on an order-independent 1:1 match including verified misses and prototype keys", async () => {
    const texts = ["__proto__", "constructor", "Av. Larco 123, Lima"];
    const returnedResults = [
      makeNotFoundResult("Av. Larco 123, Lima"),
      makeFoundResult("constructor"),
      makeFoundResult("__proto__"),
    ];
    const harness = createFakePollHarness({
      batch: { texts },
      readBatch: async () => {
        return returnedResults;
      },
    });

    const outcome = await harness.run();

    expect(outcome).toEqual({ kind: "ready", results: returnedResults });
    expect(harness.readBatch).toHaveBeenCalledTimes(1);
    expect(harness.readBatch.mock.calls[0]?.[0].batchId).toBe(BATCH_ID);
    expect(harness.readBatch.mock.calls[0]?.[0].signal).toBeInstanceOf(
      AbortSignal,
    );
    expect(harness.sleep).not.toHaveBeenCalled();
    expect(harness.claimReadRetry).not.toHaveBeenCalled();
    expect(harness.submitBatch).not.toHaveBeenCalled();
    expect(harness.checkStillRunning).toHaveBeenCalledTimes(2);
    expect(harness.inspect).toHaveBeenCalledTimes(1);
  });

  it("doubles pending backoff waits up to 60 seconds and returns ready once results arrive", async () => {
    const readyResults = DEFAULT_TEXTS.map(makeFoundResult);
    let attempts = 0;
    const harness = createFakePollHarness({
      readBatch: async () => {
        attempts += 1;
        return attempts <= 7 ? undefined : readyResults;
      },
    });

    const outcome = await harness.run();

    expect(outcome).toEqual({ kind: "ready", results: readyResults });
    expect(harness.waits.slice(0, 6)).toEqual([
      5000, 10000, 20000, 40000, 60000, 60000,
    ]);
    expect(harness.waits).toHaveLength(7);
    expect(harness.readBatch).toHaveBeenCalledTimes(8);
    expect(harness.claimReadRetry).not.toHaveBeenCalled();
  });

  it("retries the same batchId once via claimReadRetry after a read error and rechecks guards before retry GET", async () => {
    const events: string[] = [];
    const readyResults = DEFAULT_TEXTS.map(makeFoundResult);
    let readCount = 0;
    const harness = createFakePollHarness({
      checkStillRunning: async () => {
        events.push("checkStillRunning");
        return true;
      },
      readBatch: async ({ batchId }) => {
        readCount += 1;
        events.push(`readBatch:${batchId}:${readCount}`);
        if (readCount === 1) {
          throw createGeocodeBatchProviderError({
            code: "geoapify_http_error",
            classification: "read_failed",
          });
        }
        return readyResults;
      },
    });
    const baseInspect = harness.inspect.getMockImplementation()!;
    harness.inspect.mockImplementation(async () => {
      events.push("inspect");
      return baseInspect();
    });
    const baseClaimRetry = harness.claimReadRetry.getMockImplementation()!;
    harness.claimReadRetry.mockImplementation(async (submissionId) => {
      events.push(`claimReadRetry:${submissionId}`);
      return baseClaimRetry(submissionId);
    });
    const baseSleep = harness.sleep.getMockImplementation()!;
    harness.sleep.mockImplementation(async (sleepOptions) => {
      events.push(`sleep:${sleepOptions.milliseconds}`);
      return baseSleep(sleepOptions);
    });

    const outcome = await harness.run();

    expect(outcome).toEqual({ kind: "ready", results: readyResults });
    expect(harness.waits).toEqual([5000]);
    expect(harness.readBatch).toHaveBeenCalledTimes(2);
    expect(harness.claimReadRetry).toHaveBeenCalledTimes(1);
    expect(harness.claimReadRetry).toHaveBeenCalledWith(SUBMISSION_ID);
    expect(harness.submitBatch).not.toHaveBeenCalled();
    expect(events).toEqual([
      "checkStillRunning",
      "inspect",
      `readBatch:${BATCH_ID}:1`,
      "checkStillRunning",
      `claimReadRetry:${SUBMISSION_ID}`,
      "sleep:5000",
      "checkStillRunning",
      "inspect",
      `readBatch:${BATCH_ID}:2`,
      "checkStillRunning",
    ]);
  });

  it("fails as provider_unavailable after two consecutive read failures when claimReadRetry is exhausted", async () => {
    const harness = createFakePollHarness({
      readBatch: async () => {
        throw createGeocodeBatchProviderError({
          code: "geoapify_network_error",
          classification: "read_failed",
        });
      },
    });

    const outcome = await harness.run();

    expect(outcome).toEqual({
      kind: "failed",
      reason: "provider_unavailable",
    });
    expect(harness.readBatch).toHaveBeenCalledTimes(2);
    expect(harness.claimReadRetry).toHaveBeenCalledTimes(2);
    expect(harness.shutdownController.signal.aborted).toBe(false);
  });

  it("fails on the first read error without a second GET when the durable retry was already consumed across restart", async () => {
    const harness = createFakePollHarness({
      batch: { retryUsed: true },
      readBatch: async () => {
        throw createGeocodeBatchProviderError({
          code: "geoapify_http_error",
          classification: "read_failed",
        });
      },
    });

    const outcome = await harness.run();

    expect(outcome).toEqual({
      kind: "failed",
      reason: "provider_unavailable",
    });
    expect(harness.readBatch).toHaveBeenCalledTimes(1);
    expect(harness.claimReadRetry).toHaveBeenCalledTimes(1);
    expect(harness.claimReadRetry).toHaveBeenCalledWith(SUBMISSION_ID);
  });

  it("treats pending polls as normal polling and preserves the single durable retry for a later read failure", async () => {
    const readyResults = DEFAULT_TEXTS.map(makeFoundResult);
    let readCount = 0;
    const harness = createFakePollHarness({
      readBatch: async () => {
        readCount += 1;
        if (readCount <= 2) {
          return undefined;
        }
        if (readCount === 3) {
          throw new Error("transient read failure");
        }
        return readyResults;
      },
    });

    const outcome = await harness.run();

    expect(outcome).toEqual({ kind: "ready", results: readyResults });
    expect(harness.waits).toEqual([5000, 10000, 20000]);
    expect(harness.readBatch).toHaveBeenCalledTimes(4);
    expect(harness.claimReadRetry).toHaveBeenCalledTimes(1);
  });
});
