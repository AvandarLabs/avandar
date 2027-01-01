/**
 * Unit tests for `runGeocodeDataset` abort handling across every awaited
 * operation, including non-cooperative resolutions and rejections after
 * 5,001 ms with zero unhandled rejections, zero late logs, and preserved rows.
 */
import {
  collectUnhandledRejections,
  createRunGeocodeDatasetHarness,
  makeChain,
  makeFoundLookup,
} from "@job-server/jobHandlers/geocodeDataset/runGeocodeDataset/__tests__/runGeocodeDataset.fixtures";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { GeocodeDatasetState } from "@job-server/jobHandlers/geocodeDataset/GeocodeDatasetJob.types";
import type { FakeProviderOptions } from "@job-server/jobHandlers/geocodeDataset/runGeocodeDataset/__tests__/runGeocodeDataset.provider.fixtures";
import type { FakeGeocodeStoreHooks } from "@job-server/jobHandlers/geocodeDataset/runGeocodeDataset/__tests__/runGeocodeDataset.store.fixtures";

const LATE_SETTLEMENT_MS = 5_001;
const TEST_SUBMISSION_ID = "aaaaaaaa-aaaa-4aaa-8aaa-000000000001";

const ABORT_HOOK_VALUES = {
  inspect: {
    kind: "ok" as const,
    covered: [],
    submissions: [],
    lookupCount: 0,
  },
  reserve: {
    kind: "reserved" as const,
    submissionId: TEST_SUBMISSION_ID,
    textRefs: [1],
  },
  authorize: {
    kind: "dispatch" as const,
    submissionId: TEST_SUBMISSION_ID,
    textRefs: [1],
  },
  settle: {
    kind: "accepted" as const,
    batchId: "batch_late",
    deadlineAt: "2026-12-29T05:30:00.000Z",
    lookupCount: 1,
  },
  upsert: { kind: "ok" as const, written: 1 },
};

const INITIAL_ABORT_RESULTS = new Map([
  ["Active Address", makeFoundLookup("Active Address")],
]);

const INITIAL_ABORT_CHAINS = [
  makeChain({
    addressKey: "k-prior",
    levels: [{ level: 0, text: "Prior Committed" }],
  }),
  makeChain({
    addressKey: "k-active",
    levels: [{ level: 0, text: "Active Address" }],
  }),
];

const INITIAL_ABORT_ADDRESSES = [
  {
    addressKey: "k-prior",
    status: "found" as const,
    source: "provider" as const,
    latitude: -12.1,
    longitude: -77.0,
    label: "Prior Row",
  },
];

type AbortBoundary =
  | "inspect"
  | "reserve"
  | "authorize"
  | "fetch"
  | "settle"
  | "save"
  | "readBody"
  | "sleep"
  | "upsert";

type AbortScenarioOptions = {
  boundary: AbortBoundary;
  mode: "resolve" | "reject";
  abortRun: () => void;
};

function _scheduleNonCooperative<T>(
  options: Readonly<{
    mode: "resolve" | "reject";
    value: T;
    onTriggerAbort: () => void;
  }>,
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    setTimeout(() => {
      if (options.mode === "resolve") {
        resolve(options.value);
      } else {
        reject(new Error("Late non-cooperative rejection for Av. Larco 123"));
      }
    }, LATE_SETTLEMENT_MS);
    queueMicrotask(options.onTriggerAbort);
  });
}

function _makeOnceHook<T>(
  options: Readonly<{
    isActive: boolean;
    mode: "resolve" | "reject";
    value: T;
    abortRun: () => void;
  }>,
): (() => Promise<T> | undefined) | undefined {
  if (!options.isActive) {
    return undefined;
  }
  let triggered = false;
  return () => {
    if (triggered) {
      return undefined;
    }
    triggered = true;
    return _scheduleNonCooperative({
      mode: options.mode,
      value: options.value,
      onTriggerAbort: options.abortRun,
    });
  };
}

function _buildStoreAbortHooks(
  options: Readonly<AbortScenarioOptions>,
): FakeGeocodeStoreHooks {
  const { boundary, mode, abortRun } = options;
  return {
    onInspect: _makeOnceHook({
      isActive: boundary === "inspect",
      mode,
      value: ABORT_HOOK_VALUES.inspect,
      abortRun,
    }),
    onReserve: _makeOnceHook({
      isActive: boundary === "reserve",
      mode,
      value: ABORT_HOOK_VALUES.reserve,
      abortRun,
    }),
    onAuthorize: _makeOnceHook({
      isActive: boundary === "authorize",
      mode,
      value: ABORT_HOOK_VALUES.authorize,
      abortRun,
    }),
    onSettle: _makeOnceHook({
      isActive: boundary === "settle",
      mode,
      value: ABORT_HOOK_VALUES.settle,
      abortRun,
    }),
    onUpsert: _makeOnceHook({
      isActive: boundary === "upsert",
      mode,
      value: ABORT_HOOK_VALUES.upsert,
      abortRun,
    }),
  };
}

function _buildProviderAbortOverrides(
  options: Readonly<AbortScenarioOptions>,
): FakeProviderOptions {
  const { boundary, mode, abortRun } = options;
  return {
    submitBatch:
      boundary === "fetch"
        ? () => {
            return _scheduleNonCooperative({
              mode,
              value: { batchId: "batch_past_grace" },
              onTriggerAbort: abortRun,
            });
          }
        : undefined,
    readBatch:
      boundary === "readBody"
        ? () => {
            return _scheduleNonCooperative({
              mode,
              value: [makeFoundLookup("Active Address")],
              onTriggerAbort: abortRun,
            });
          }
        : undefined,
  };
}

function _buildSleepAndSaveOverrides(
  options: Readonly<
    AbortScenarioOptions & {
      onSaveSnapshot: (state: GeocodeDatasetState) => void;
    }
  >,
): {
  sleep?: () => Promise<void>;
  saveState?: (state: GeocodeDatasetState) => Promise<void>;
} {
  const { boundary, mode, abortRun, onSaveSnapshot } = options;
  return {
    sleep:
      boundary === "sleep"
        ? () => {
            return _scheduleNonCooperative({
              mode,
              value: undefined,
              onTriggerAbort: abortRun,
            });
          }
        : undefined,
    saveState:
      boundary === "save"
        ? (state) => {
            onSaveSnapshot(state);
            return _scheduleNonCooperative({
              mode,
              value: undefined,
              onTriggerAbort: abortRun,
            });
          }
        : undefined,
  };
}

function _buildAbortHarness(
  options: Readonly<{ boundary: AbortBoundary; mode: "resolve" | "reject" }>,
): ReturnType<typeof createRunGeocodeDatasetHarness> {
  const { boundary, mode } = options;
  const refs = {
    abort: () => {},
    pushSaved: (_state: GeocodeDatasetState) => {},
  };
  const abortRun = () => {
    refs.abort();
  };
  const hookOpts = { boundary, mode, abortRun };
  const harness = createRunGeocodeDatasetHarness({
    chains: INITIAL_ABORT_CHAINS,
    initialAddresses: INITIAL_ABORT_ADDRESSES,
    resultsByText: INITIAL_ABORT_RESULTS,
    pendingPollsBeforeReady: boundary === "sleep" ? 1 : 0,
    storeHooks: _buildStoreAbortHooks(hookOpts),
    providerOverrides: _buildProviderAbortOverrides(hookOpts),
    ..._buildSleepAndSaveOverrides({
      ...hookOpts,
      onSaveSnapshot: (state) => {
        refs.pushSaved(state);
      },
    }),
  });
  refs.abort = () => {
    harness.shutdownController.abort();
  };
  refs.pushSaved = (state) => {
    harness.savedStates.push(structuredClone(state));
  };
  return harness;
}

describe("runGeocodeDataset abort boundaries and 5,001 ms non-cooperative settlement", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it.each<AbortBoundary>([
    "inspect",
    "reserve",
    "authorize",
    "fetch",
    "settle",
    "save",
    "readBody",
    "sleep",
    "upsert",
  ])(
    "stops immediately on abort during %s and ignores non-cooperative 5,001 ms resolve and reject",
    async (boundary) => {
      const modes: Array<"resolve" | "reject"> = ["resolve", "reject"];
      await modes.reduce(async (chain, mode) => {
        await chain;
        const harness = _buildAbortHarness({ boundary, mode });
        const rejections = await collectUnhandledRejections(async () => {
          const outcome = await harness.run();
          expect(outcome).toEqual({ status: "cancelled" });

          const eventsAtStop = harness.ledger.events.length;
          const logsAtStop = harness.logger.entries.length;
          const reconcileAtStop = harness.ledger.reconcileEvents.length;

          await vi.advanceTimersByTimeAsync(LATE_SETTLEMENT_MS + 50);

          expect(harness.ledger.events).toHaveLength(eventsAtStop);
          expect(harness.logger.entries).toHaveLength(logsAtStop);
          expect(harness.ledger.reconcileEvents).toHaveLength(reconcileAtStop);
          expect(harness.ledger.addressesByKey.get("k-prior")).toMatchObject({
            status: "found",
            label: "Prior Row",
          });
        });
        expect(rejections).toEqual([]);
      }, Promise.resolve());
    },
  );
});
