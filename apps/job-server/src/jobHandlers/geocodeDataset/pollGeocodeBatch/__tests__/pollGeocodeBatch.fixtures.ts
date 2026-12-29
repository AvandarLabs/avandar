/**
 * Shared test fixtures and deterministic fake harness for `pollGeocodeBatch`
 * test suites.
 */
import { pollGeocodeBatch } from "@job-server/jobHandlers/geocodeDataset/pollGeocodeBatch/pollGeocodeBatch";
import { vi } from "vitest";
import type { GeocodeLookupResult } from "$/utils/geocoding/geocodeResolution.types";
import type { GeocodeBatchProvider } from "@job-server/jobHandlers/geocodeDataset/GeocodeBatchProvider.types";
import type {
  GeocodeBatchRecord,
  GeocodeDatasetStore,
  GeocodeStoreClaimReadRetryOutcome,
  GeocodeStoreInspectOutcome,
  GeocodeSubmissionRecord,
} from "@job-server/jobHandlers/geocodeDataset/GeocodeDatasetJob.types";
import type { GeocodeBatchPollOutcome } from "@job-server/jobHandlers/geocodeDataset/pollGeocodeBatch/pollGeocodeBatch";

/** Default submission UUID used across polling test fixtures. */
export const SUBMISSION_ID = "11111111-1111-4111-8111-111111111111";

/** Default accepted provider batch ID used across polling test fixtures. */
export const BATCH_ID = "batch_known_001";

/** Fixed epoch start timestamp used by fake clocks in polling tests. */
export const BASE_TIME_MS = Date.parse("2026-12-29T05:00:00.000Z");

/** Standard 30-minute batch polling deadline duration in milliseconds. */
export const THIRTY_MINUTES_MS = 30 * 60_000;

/** Default saved texts for a two-text accepted geocoding batch. */
export const DEFAULT_TEXTS = ["Av. Larco 123, Lima", "Miraflores, Lima"];

type FakeSleepFn = (
  options: Readonly<{ milliseconds: number; signal: AbortSignal }>,
) => Promise<void>;

type FakeInspectSpy = ReturnType<
  typeof vi.fn<() => Promise<GeocodeStoreInspectOutcome>>
>;

type FakeClaimRetrySpy = ReturnType<
  typeof vi.fn<
    (submissionId: string) => Promise<GeocodeStoreClaimReadRetryOutcome>
  >
>;

type FakePollHarnessOverrides = {
  batch?: Readonly<Partial<GeocodeBatchRecord>>;
  initialNowMs?: number;
  now?: () => number;
  sleep?: FakeSleepFn;
  checkStillRunning?: () => Promise<boolean>;
  inspect?: () => Promise<GeocodeStoreInspectOutcome>;
  claimReadRetry?: (
    submissionId: string,
  ) => Promise<GeocodeStoreClaimReadRetryOutcome>;
  readBatch?: GeocodeBatchProvider["readBatch"];
};

/**
 * Deterministic test harness exposing fake clock controls, spies, and a bound
 * `run` helper for exercising `pollGeocodeBatch`.
 */
export type FakePollHarness = {
  batch: GeocodeBatchRecord;
  shutdownController: AbortController;
  waits: number[];
  getNowMs: () => number;
  setNowMs: (nextMs: number) => void;
  advanceNowMs: (deltaMs: number) => void;
  checkStillRunning: ReturnType<typeof vi.fn<() => Promise<boolean>>>;
  inspect: FakeInspectSpy;
  claimReadRetry: FakeClaimRetrySpy;
  readBatch: ReturnType<typeof vi.fn<GeocodeBatchProvider["readBatch"]>>;
  submitBatch: ReturnType<typeof vi.fn<GeocodeBatchProvider["submitBatch"]>>;
  sleep: ReturnType<typeof vi.fn<FakeSleepFn>>;
  run: () => Promise<GeocodeBatchPollOutcome>;
};

type FakeClock = {
  now: () => number;
  waits: number[];
  sleep: ReturnType<typeof vi.fn<FakeSleepFn>>;
  getNowMs: () => number;
  setNowMs: (nextMs: number) => void;
  advanceNowMs: (deltaMs: number) => void;
};

/** Builds a valid `GeocodeBatchRecord` fixture with optional overrides. */
export function makeBatchRecord(
  overrides: Readonly<Partial<GeocodeBatchRecord>> = {},
): GeocodeBatchRecord {
  return {
    submissionId: SUBMISSION_ID,
    batchId: BATCH_ID,
    texts: [...DEFAULT_TEXTS],
    deadlineAt: new Date(BASE_TIME_MS + THIRTY_MINUTES_MS).toISOString(),
    retryUsed: false,
    ...overrides,
  };
}

/** Builds a valid found `GeocodeLookupResult` for `text`. */
export function makeFoundResult(text: string): GeocodeLookupResult {
  return {
    text,
    isFound: true,
    latitude: -12.1219,
    longitude: -77.0297,
    label: `${text}, Peru`,
    confidence: 0.92,
    resultType: "building",
  };
}

/** Builds a valid explicit miss `GeocodeLookupResult` for `text`. */
export function makeNotFoundResult(text: string): GeocodeLookupResult {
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

/** Builds an accepted `GeocodeSubmissionRecord` matching the default batch. */
export function makeAcceptedSubmission(
  overrides: Readonly<Partial<GeocodeSubmissionRecord>> = {},
): GeocodeSubmissionRecord {
  return {
    submissionId: SUBMISSION_ID,
    sequenceNo: 1,
    level: 0,
    textRefs: [0, 1],
    lookupCount: 2,
    firstCount: 2,
    status: "accepted",
    providerBatchId: BATCH_ID,
    deadlineAt: new Date(BASE_TIME_MS + THIRTY_MINUTES_MS).toISOString(),
    retryUsed: false,
    ...overrides,
  };
}

/** Builds an `ok` inspect outcome containing `submissions`. */
export function makeInspectOk(
  submissions: readonly GeocodeSubmissionRecord[] = [makeAcceptedSubmission()],
): GeocodeStoreInspectOutcome {
  return {
    kind: "ok",
    covered: [],
    submissions: [...submissions],
    lookupCount: submissions.reduce((sum, entry) => {
      return sum + entry.lookupCount;
    }, 0),
  };
}

/**
 * Runs `action` while listening for unhandled promise rejections and returns
 * every rejection captured before the next macrotask turn.
 */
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
    await new Promise<void>((resolve) => {
      setTimeout(resolve, 0);
    });
  } finally {
    process.off("unhandledRejection", onUnhandled);
  }
  return captured;
}

function _buildFakeClock(
  overrides: Readonly<FakePollHarnessOverrides>,
): FakeClock {
  const waits: number[] = [];
  let currentMs = overrides.initialNowMs ?? BASE_TIME_MS;
  const now =
    overrides.now ??
    (() => {
      return currentMs;
    });
  const sleep = vi.fn<FakeSleepFn>(
    overrides.sleep ??
      (async ({ milliseconds, signal }) => {
        waits.push(milliseconds);
        if (signal.aborted) {
          throw new DOMException("Aborted", "AbortError");
        }
        currentMs += milliseconds;
      }),
  );
  return {
    now,
    waits,
    sleep,
    getNowMs: () => {
      return currentMs;
    },
    setNowMs: (nextMs) => {
      currentMs = nextMs;
    },
    advanceNowMs: (deltaMs) => {
      currentMs += deltaMs;
    },
  };
}

function _unexpectedStoreCall(): Promise<never> {
  return Promise.reject(new Error("Unexpected store mutation during polling"));
}

function _makeDefaultInspect(
  options: Readonly<{
    batch: Readonly<GeocodeBatchRecord>;
    isRetryConsumed: () => boolean;
  }>,
): () => Promise<GeocodeStoreInspectOutcome> {
  const { batch, isRetryConsumed } = options;
  return async () => {
    return makeInspectOk([
      makeAcceptedSubmission({
        submissionId: batch.submissionId,
        providerBatchId: batch.batchId,
        deadlineAt: batch.deadlineAt,
        retryUsed: isRetryConsumed(),
      }),
    ]);
  };
}

function _makeDefaultClaimReadRetry(
  retryState: { consumed: boolean },
): () => Promise<GeocodeStoreClaimReadRetryOutcome> {
  return async () => {
    if (retryState.consumed) {
      return { kind: "exhausted" };
    }
    retryState.consumed = true;
    return { kind: "retry" };
  };
}

function _buildFakeStore(
  options: Readonly<{
    batch: Readonly<GeocodeBatchRecord>;
    overrides: Readonly<FakePollHarnessOverrides>;
  }>,
): {
  store: GeocodeDatasetStore;
  inspect: FakeInspectSpy;
  claimReadRetry: FakeClaimRetrySpy;
} {
  const { batch, overrides } = options;
  const retryState = { consumed: batch.retryUsed };
  const inspect = vi.fn(
    overrides.inspect ??
      _makeDefaultInspect({
        batch,
        isRetryConsumed: () => {
          return retryState.consumed;
        },
      }),
  );
  const claimReadRetry = vi.fn(
    overrides.claimReadRetry ?? _makeDefaultClaimReadRetry(retryState),
  );
  return {
    inspect,
    claimReadRetry,
    store: {
      inspect,
      reserve: _unexpectedStoreCall,
      authorize: _unexpectedStoreCall,
      settle: _unexpectedStoreCall,
      claimReadRetry,
      upsertProviderResults: _unexpectedStoreCall,
    },
  };
}

function _buildFakeProvider(
  options: Readonly<{
    batch: Readonly<GeocodeBatchRecord>;
    overrides: Readonly<FakePollHarnessOverrides>;
  }>,
): {
  provider: GeocodeBatchProvider;
  readBatch: ReturnType<typeof vi.fn<GeocodeBatchProvider["readBatch"]>>;
  submitBatch: ReturnType<typeof vi.fn<GeocodeBatchProvider["submitBatch"]>>;
} {
  const readBatch = vi.fn(
    options.overrides.readBatch ??
      (async () => {
        return options.batch.texts.map(makeFoundResult);
      }),
  );
  const submitBatch = vi.fn<GeocodeBatchProvider["submitBatch"]>(async () => {
    throw new Error("pollGeocodeBatch must never call submitBatch");
  });
  return { provider: { submitBatch, readBatch }, readBatch, submitBatch };
}

/**
 * Creates a fake clock, store, provider, progress check, sleep spy, and
 * shutdown controller wired to `pollGeocodeBatch`.
 */
export function createFakePollHarness(
  overrides: Readonly<FakePollHarnessOverrides> = {},
): FakePollHarness {
  const batch = makeBatchRecord(overrides.batch);
  const shutdownController = new AbortController();
  const clock = _buildFakeClock(overrides);
  const fakeStore = _buildFakeStore({ batch, overrides });
  const fakeProvider = _buildFakeProvider({ batch, overrides });
  const checkStillRunning = vi.fn(
    overrides.checkStillRunning ??
      (async () => {
        return true;
      }),
  );

  return {
    batch,
    shutdownController,
    waits: clock.waits,
    getNowMs: clock.getNowMs,
    setNowMs: clock.setNowMs,
    advanceNowMs: clock.advanceNowMs,
    checkStillRunning,
    inspect: fakeStore.inspect,
    claimReadRetry: fakeStore.claimReadRetry,
    readBatch: fakeProvider.readBatch,
    submitBatch: fakeProvider.submitBatch,
    sleep: clock.sleep,
    run: () => {
      return pollGeocodeBatch({
        batch,
        provider: fakeProvider.provider,
        store: fakeStore.store,
        shutdownSignal: shutdownController.signal,
        checkStillRunning,
        sleep: clock.sleep,
        now: clock.now,
      });
    },
  };
}
