/**
 * Deterministic fake `GeocodeBatchProvider` and fake clock builders for
 * `runGeocodeDataset` unit suites and lifecycle integration tests.
 */
import type { GeocodeLookupResult } from "$/utils/geocoding/geocodeResolution.types";
import type { GeocodeBatchProvider } from "@job-server/jobHandlers/geocodeDataset/GeocodeBatchProvider.types";
import type { GeocodeDatasetDependencies } from "@job-server/jobHandlers/geocodeDataset/GeocodeDatasetJob.types";

/** Base epoch timestamp shared by fake clocks in geocode dataset tests. */
export const BASE_TIME_MS = Date.parse("2026-12-29T05:00:00.000Z");

/** Builds a valid found `GeocodeLookupResult` for `text`. */
export function makeFoundLookup(
  text: string,
  overrides: Readonly<Partial<GeocodeLookupResult>> = {},
): GeocodeLookupResult {
  return {
    text,
    isFound: true,
    latitude: -12.1219,
    longitude: -77.0297,
    label: `${text}, Peru`,
    confidence: 0.9,
    resultType: "building",
    ...overrides,
  };
}

/** Builds a valid explicit miss `GeocodeLookupResult` for `text`. */
export function makeMissLookup(text: string): GeocodeLookupResult {
  return {
    text,
    isFound: false,
    latitude: undefined,
    longitude: undefined,
    label: undefined,
    confidence: undefined,
    resultType: undefined,
  };
}

/** Options configuring `createFakeGeocodeProvider`. */
export type FakeProviderOptions = {
  resultsByText?: ReadonlyMap<string, GeocodeLookupResult>;
  pendingPollsBeforeReady?: number;
  submitBatch?: GeocodeBatchProvider["submitBatch"];
  readBatch?: GeocodeBatchProvider["readBatch"];
};

/** Fake `GeocodeBatchProvider` tracking POSTs, acceptances, and GET reads. */
export type FakeGeocodeProvider = {
  provider: GeocodeBatchProvider;
  submittedBatches: Array<{ batchId: string; texts: string[] }>;
  postAttempts: string[][];
  readBatchIds: string[];
  batchTextsById: Map<string, string[]>;
};

/** Deterministic fake clock and sleep controls for geocode dataset tests. */
export type FakeGeocodeClock = {
  now: () => number;
  setNowMs: (value: number) => void;
  advanceNowMs: (deltaMs: number) => void;
  waits: number[];
  sleep: GeocodeDatasetDependencies["sleep"];
};

function _makeDefaultSubmitImpl(
  options: Readonly<{
    submittedBatches: Array<{ batchId: string; texts: string[] }>;
    batchTextsById: Map<string, string[]>;
    pendingRemaining: Map<string, number>;
    pendingPollsBeforeReady: number;
  }>,
): GeocodeBatchProvider["submitBatch"] {
  let seq = 1;
  return async (request) => {
    const batchId = `batch_${seq}`;
    seq += 1;
    const texts = [...request.texts];
    options.submittedBatches.push({ batchId, texts });
    options.batchTextsById.set(batchId, texts);
    options.pendingRemaining.set(batchId, options.pendingPollsBeforeReady);
    return { batchId };
  };
}

function _makeDefaultReadImpl(
  options: Readonly<{
    batchTextsById: ReadonlyMap<string, string[]>;
    pendingRemaining: Map<string, number>;
    resultsByText?: ReadonlyMap<string, GeocodeLookupResult>;
  }>,
): GeocodeBatchProvider["readBatch"] {
  return async ({ batchId }) => {
    const remaining = options.pendingRemaining.get(batchId) ?? 0;
    if (remaining > 0) {
      options.pendingRemaining.set(batchId, remaining - 1);
      return undefined;
    }
    return (options.batchTextsById.get(batchId) ?? []).map((text) => {
      return options.resultsByText?.get(text) ?? makeMissLookup(text);
    });
  };
}

/** Creates a deterministic fake batch provider backed by a text result map. */
export function createFakeGeocodeProvider(
  options: Readonly<FakeProviderOptions> = {},
): FakeGeocodeProvider {
  const submittedBatches: Array<{ batchId: string; texts: string[] }> = [];
  const postAttempts: string[][] = [];
  const readBatchIds: string[] = [];
  const batchTextsById = new Map<string, string[]>();
  const pendingRemaining = new Map<string, number>();

  const submitImpl =
    options.submitBatch ??
    _makeDefaultSubmitImpl({
      submittedBatches,
      batchTextsById,
      pendingRemaining,
      pendingPollsBeforeReady: options.pendingPollsBeforeReady ?? 0,
    });
  const readImpl =
    options.readBatch ??
    _makeDefaultReadImpl({
      batchTextsById,
      pendingRemaining,
      resultsByText: options.resultsByText,
    });

  return {
    submittedBatches,
    postAttempts,
    readBatchIds,
    batchTextsById,
    provider: {
      submitBatch: async (request) => {
        postAttempts.push([...request.texts]);
        return await submitImpl(request);
      },
      readBatch: async (request) => {
        readBatchIds.push(request.batchId);
        return await readImpl(request);
      },
    },
  };
}

/** Creates a deterministic fake clock and signal-aware sleep function. */
export function createFakeGeocodeClock(
  customSleep?: GeocodeDatasetDependencies["sleep"],
): FakeGeocodeClock {
  let nowMs = BASE_TIME_MS;
  const waits: number[] = [];
  return {
    now: () => {
      return nowMs;
    },
    setNowMs: (value) => {
      nowMs = value;
    },
    advanceNowMs: (deltaMs) => {
      nowMs += deltaMs;
    },
    waits,
    sleep:
      customSleep ??
      (async ({ milliseconds, signal }) => {
        waits.push(milliseconds);
        if (signal.aborted) {
          throw new DOMException("Aborted", "AbortError");
        }
        nowMs += milliseconds;
      }),
  };
}

/** Captures unhandled rejections produced while `action` runs. */
export async function collectUnhandledRejections(
  action: () => Promise<void>,
): Promise<unknown[]> {
  const captured: unknown[] = [];
  const onUnhandled = (reason: unknown) => {
    captured.push(reason);
  };
  process.on("unhandledRejection", onUnhandled);
  try {
    await action();
    await Promise.resolve();
    await Promise.resolve();
  } finally {
    process.off("unhandledRejection", onUnhandled);
  }
  return captured;
}
