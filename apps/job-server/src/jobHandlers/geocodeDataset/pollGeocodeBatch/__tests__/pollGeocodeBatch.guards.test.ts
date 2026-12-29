/**
 * Behavioral tests for `pollGeocodeBatch` shutdown abort handling, progress
 * checks before and after every GET, and scoped store inspect/retry guards.
 */
import { getEventListeners } from "node:events";
import {
  BATCH_ID,
  collectUnhandledRejections,
  createFakePollHarness,
  DEFAULT_TEXTS,
  makeAcceptedSubmission,
  makeFoundResult,
  makeInspectOk,
} from "@job-server/jobHandlers/geocodeDataset/pollGeocodeBatch/__tests__/pollGeocodeBatch.fixtures";
import { createGeocodeStoreError } from "@job-server/jobStore/createSupabaseJobStore/geocodeStoreRpcHelpers";
import { describe, expect, it } from "vitest";
import type { GeocodeLookupResult } from "$/utils/geocoding/geocodeResolution.types";

describe("pollGeocodeBatch shutdown, progress, and store guards", () => {
  it("returns cancelled immediately with zero calls when shutdownSignal is pre-aborted", async () => {
    const harness = createFakePollHarness();
    harness.shutdownController.abort();

    const outcome = await harness.run();

    expect(outcome).toEqual({ kind: "cancelled" });
    expect(harness.checkStillRunning).not.toHaveBeenCalled();
    expect(harness.inspect).not.toHaveBeenCalled();
    expect(harness.readBatch).not.toHaveBeenCalled();
    expect(harness.sleep).not.toHaveBeenCalled();
  });

  it("cancels cleanly during sleep with zero further reads and no leaked listeners", async () => {
    const sleepStarted = Promise.withResolvers<void>();
    const stalledSleep = Promise.withResolvers<void>();
    const harness = createFakePollHarness({
      readBatch: async () => {
        return undefined;
      },
      sleep: ({ signal }) => {
        sleepStarted.resolve();
        signal.addEventListener(
          "abort",
          () => {
            stalledSleep.reject(new DOMException("Aborted", "AbortError"));
          },
          { once: true },
        );
        return stalledSleep.promise;
      },
    });

    const outcomePromise = harness.run();
    const safeOutcome = outcomePromise.catch(() => {});
    await Promise.race([sleepStarted.promise, safeOutcome]);
    harness.shutdownController.abort();

    await expect(outcomePromise).resolves.toEqual({ kind: "cancelled" });
    expect(harness.sleep).toHaveBeenCalledTimes(1);
    expect(harness.readBatch).toHaveBeenCalledTimes(1);
    expect(
      getEventListeners(harness.shutdownController.signal, "abort"),
    ).toEqual([]);
  });

  it.each([
    ["checkStillRunning", 0],
    ["inspect", 0],
    ["readBatch", 1],
    ["postReadCheckStillRunning", 1],
    ["claimReadRetry", 1],
  ] as const)(
    "cancels cleanly on shutdown abort during %s without unhandled rejections",
    async (stage, expectedReadCount) => {
      const entered = Promise.withResolvers<void>();
      const deferred = Promise.withResolvers<never>();
      let progressCalls = 0;
      const harness = createFakePollHarness({
        checkStillRunning: () => {
          progressCalls += 1;
          if (
            (stage === "checkStillRunning" && progressCalls === 1) ||
            (stage === "postReadCheckStillRunning" && progressCalls === 2)
          ) {
            entered.resolve();
            return deferred.promise;
          }
          return Promise.resolve(true);
        },
        inspect:
          stage === "inspect"
            ? () => {
                entered.resolve();
                return deferred.promise;
              }
            : undefined,
        readBatch:
          stage === "readBatch"
            ? () => {
                entered.resolve();
                return deferred.promise;
              }
            : stage === "claimReadRetry"
              ? async () => {
                  throw new Error("provider failure");
                }
              : undefined,
        claimReadRetry:
          stage === "claimReadRetry"
            ? () => {
                entered.resolve();
                return deferred.promise;
              }
            : undefined,
      });

      let outcome: unknown;
      const unhandled = await collectUnhandledRejections(async () => {
        const pending = harness.run();
        const safePending = pending.catch(() => {});
        await Promise.race([entered.promise, safePending]);
        harness.shutdownController.abort();
        outcome = await pending;
        deferred.reject(new Error(`late rejection in ${stage}`));
      });

      expect(outcome).toEqual({ kind: "cancelled" });
      expect(unhandled).toEqual([]);
      expect(harness.readBatch).toHaveBeenCalledTimes(expectedReadCount);
      expect(
        getEventListeners(harness.shutdownController.signal, "abort"),
      ).toEqual([]);
    },
  );

  it("cancels immediately when checkStillRunning returns false before GET", async () => {
    const harness = createFakePollHarness({
      checkStillRunning: async () => {
        return false;
      },
    });

    const outcome = await harness.run();

    expect(outcome).toEqual({ kind: "cancelled" });
    expect(harness.inspect).not.toHaveBeenCalled();
    expect(harness.readBatch).not.toHaveBeenCalled();
  });

  it("cancels immediately without sleeping when checkStillRunning returns false after a pending GET", async () => {
    const progressReplies = [true, false];
    const harness = createFakePollHarness({
      checkStillRunning: async () => {
        return progressReplies.shift() ?? false;
      },
      readBatch: async () => {
        return undefined;
      },
    });

    const outcome = await harness.run();

    expect(outcome).toEqual({ kind: "cancelled" });
    expect(harness.readBatch).toHaveBeenCalledTimes(1);
    expect(harness.sleep).not.toHaveBeenCalled();
  });

  it("cancels immediately without consuming results when checkStillRunning returns false after a ready GET", async () => {
    const progressReplies = [true, false];
    const harness = createFakePollHarness({
      checkStillRunning: async () => {
        return progressReplies.shift() ?? false;
      },
      readBatch: async () => {
        return DEFAULT_TEXTS.map(makeFoundResult);
      },
    });

    const outcome = await harness.run();

    expect(outcome).toEqual({ kind: "cancelled" });
    expect(harness.readBatch).toHaveBeenCalledTimes(1);
    expect(harness.claimReadRetry).not.toHaveBeenCalled();
  });

  it("cancels immediately without claiming a retry when checkStillRunning returns false after a failed GET", async () => {
    const replies = [true, false];
    const harness = createFakePollHarness({
      checkStillRunning: async () => {
        return replies.shift() ?? false;
      },
      readBatch: async () => {
        throw new Error("read failure");
      },
    });

    await expect(harness.run()).resolves.toEqual({ kind: "cancelled" });
    expect(harness.readBatch).toHaveBeenCalledTimes(1);
    expect(harness.claimReadRetry).not.toHaveBeenCalled();
  });

  it("cancels immediately without a second GET when checkStillRunning returns false before retry GET", async () => {
    const replies = [true, true, false];
    const harness = createFakePollHarness({
      checkStillRunning: async () => {
        return replies.shift() ?? false;
      },
      readBatch: async (): Promise<GeocodeLookupResult[]> => {
        throw new Error("read failure");
      },
    });

    await expect(harness.run()).resolves.toEqual({ kind: "cancelled" });
    expect(harness.claimReadRetry).toHaveBeenCalledTimes(1);
    expect(harness.inspect).toHaveBeenCalledTimes(1);
    expect(harness.readBatch).toHaveBeenCalledTimes(1);
  });

  it("returns cancelled with zero GETs when store.inspect returns lost", async () => {
    const harness = createFakePollHarness({
      inspect: async () => {
        return { kind: "lost" };
      },
    });

    await expect(harness.run()).resolves.toEqual({ kind: "cancelled" });
    expect(harness.readBatch).not.toHaveBeenCalled();
  });

  it("returns stale with zero GETs when store.inspect returns stale before initial GET", async () => {
    const harness = createFakePollHarness({
      inspect: async () => {
        return {
          kind: "stale",
          foundCount: 0,
          notFoundCount: 0,
          lookupCount: 0,
        };
      },
    });

    await expect(harness.run()).resolves.toEqual({ kind: "stale" });
    expect(harness.readBatch).not.toHaveBeenCalled();
  });

  it("returns stale without a second GET when store.inspect returns stale before retry GET", async () => {
    const inspectOutcomes = [
      makeInspectOk(),
      {
        kind: "stale" as const,
        foundCount: 0,
        notFoundCount: 0,
        lookupCount: 0,
      },
    ];
    const harness = createFakePollHarness({
      inspect: async () => {
        return inspectOutcomes.shift() ?? { kind: "lost" };
      },
      readBatch: async () => {
        throw new Error("read error");
      },
    });

    await expect(harness.run()).resolves.toEqual({ kind: "stale" });
    expect(harness.claimReadRetry).toHaveBeenCalledTimes(1);
    expect(harness.readBatch).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["missing submission", makeInspectOk([])],
    [
      "non-accepted status",
      makeInspectOk([makeAcceptedSubmission({ status: "ambiguous" })]),
    ],
    [
      "mismatched providerBatchId",
      makeInspectOk([
        makeAcceptedSubmission({ providerBatchId: `${BATCH_ID}_other` }),
      ]),
    ],
    [
      "undefined providerBatchId",
      makeInspectOk([makeAcceptedSubmission({ providerBatchId: undefined })]),
    ],
  ])(
    "fails closed with zero GETs when store.inspect returns %s",
    async (_label, inspectOutcome) => {
      const harness = createFakePollHarness({
        inspect: async () => {
          return inspectOutcome;
        },
      });

      await expect(harness.run()).resolves.toEqual({
        kind: "failed",
        reason: "provider_unavailable",
      });
      expect(harness.readBatch).not.toHaveBeenCalled();
    },
  );

  it("returns cancelled without a retry GET when store.claimReadRetry returns lost", async () => {
    const harness = createFakePollHarness({
      readBatch: async () => {
        throw new Error("read error");
      },
      claimReadRetry: async () => {
        return { kind: "lost" };
      },
    });

    await expect(harness.run()).resolves.toEqual({ kind: "cancelled" });
    expect(harness.readBatch).toHaveBeenCalledTimes(1);
  });

  it("returns stale without a retry GET when store.claimReadRetry returns stale", async () => {
    const harness = createFakePollHarness({
      readBatch: async () => {
        throw new Error("read error");
      },
      claimReadRetry: async () => {
        return { kind: "stale" };
      },
    });

    await expect(harness.run()).resolves.toEqual({ kind: "stale" });
    expect(harness.readBatch).toHaveBeenCalledTimes(1);
  });

  it("propagates transient non-deadline errors from store.inspect without calling readBatch", async () => {
    const inspectError = createGeocodeStoreError("rpc_failed");
    const harness = createFakePollHarness({
      inspect: async () => {
        throw inspectError;
      },
    });

    await expect(harness.run()).rejects.toBe(inspectError);
    expect(harness.readBatch).not.toHaveBeenCalled();
  });

  it("propagates transient non-deadline errors from store.claimReadRetry without a second GET", async () => {
    const retryError = createGeocodeStoreError("timeout");
    const harness = createFakePollHarness({
      readBatch: async () => {
        throw new Error("provider failure");
      },
      claimReadRetry: async () => {
        throw retryError;
      },
    });

    await expect(harness.run()).rejects.toBe(retryError);
    expect(harness.readBatch).toHaveBeenCalledTimes(1);
  });
});
