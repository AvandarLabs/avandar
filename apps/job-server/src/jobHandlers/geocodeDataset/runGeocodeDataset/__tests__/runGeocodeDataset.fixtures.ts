import {
  BASE_TIME_MS,
  collectUnhandledRejections,
  createFakeGeocodeClock,
  createFakeGeocodeProvider,
  makeFoundLookup,
  makeMissLookup,
} from "@job-server/jobHandlers/geocodeDataset/runGeocodeDataset/__tests__/runGeocodeDataset.provider.fixtures";
import { createFakeGeocodeLedger } from "@job-server/jobHandlers/geocodeDataset/runGeocodeDataset/__tests__/runGeocodeDataset.store.fixtures";
import { runGeocodeDataset } from "@job-server/jobHandlers/geocodeDataset/runGeocodeDataset/runGeocodeDataset";
import { submitAuthorizedBatch } from "@job-server/jobHandlers/geocodeDataset/submitAuthorizedBatch/submitAuthorizedBatch";
import { createRecordingLogger } from "@job-server/testing/createRecordingLogger";
import { createTestClaimedJob } from "@job-server/testing/createTestClaimedJob";
/**
 * Shared chain builders and harness factory for `runGeocodeDataset` unit
 * suites and lifecycle integration tests.
 */
import { uuid } from "$/lib/uuid";
import type { BackgroundJob } from "$/models/jobs/BackgroundJob/BackgroundJob";
import type { GeocodeLookupResult } from "$/utils/geocoding/geocodeResolution.types";
import type { GeocodeChain } from "$/utils/geocoding/geocoding.types";
import type {
  GeocodeDatasetDependencies,
  GeocodeDatasetPayload,
  GeocodeDatasetState,
  GeocodeDatasetStore,
  GeocodeSubmissionRecord,
} from "@job-server/jobHandlers/geocodeDataset/GeocodeDatasetJob.types";
import type {
  FakeGeocodeProvider,
  FakeProviderOptions,
} from "@job-server/jobHandlers/geocodeDataset/runGeocodeDataset/__tests__/runGeocodeDataset.provider.fixtures";
import type {
  FakeAddressRow,
  FakeGeocodeLedger,
  FakeGeocodeStoreHooks,
} from "@job-server/jobHandlers/geocodeDataset/runGeocodeDataset/__tests__/runGeocodeDataset.store.fixtures";
import type {
  JobHandlerContext,
  JobHandlerOutcome,
} from "@job-server/jobHandlers/JobHandler.types";
import type { RecordingLogger } from "@job-server/testing/createRecordingLogger";

export {
  BASE_TIME_MS,
  collectUnhandledRejections,
  createFakeGeocodeProvider,
  makeFoundLookup,
  makeMissLookup,
};
export type { FakeGeocodeProvider };

/** Fixed dataset geocoding binding UUID shared across test payloads. */
export const BINDING_ID = "11111111-1111-4111-8111-111111111111";

/** Fixed dataset UUID shared across test payloads and jobs. */
export const DATASET_ID = "22222222-2222-4222-8222-222222222222";

/** Fixed workspace UUID shared across test payloads and jobs. */
export const WORKSPACE_ID = "44444444-4444-4444-8444-444444444444";

/** Fixed input address column UUID used in default test bindings. */
export const COLUMN_ID = "66666666-6666-4666-8666-666666666666";

/** Synthetic claim UUID representing the primary worker lease in tests. */
export const CLAIM_ID_A = "55555555-5555-4555-8555-555555555555";

/** Synthetic claim UUID representing a replacement worker lease in tests. */
export const CLAIM_ID_B = "77777777-7777-4777-8777-777777777777";

/** Builds a valid `GeocodeDatasetPayload` containing `chains`. */
export function makePayload(
  chains: readonly GeocodeChain[],
  overrides: Readonly<Partial<GeocodeDatasetPayload>> = {},
): GeocodeDatasetPayload {
  return {
    id: BINDING_ID,
    updatedAt: "2026-12-29T04:00:00.123456Z",
    datasetId: DATASET_ID,
    workspaceId: WORKSPACE_ID,
    addressColumnIds: [COLUMN_ID],
    countryCode: "pe",
    language: "es",
    chains: chains.map((chain) => {
      return {
        ...chain,
        levels: chain.levels.map((entry) => {
          return { ...entry };
        }),
      };
    }),
    ...overrides,
  };
}

/** Builds one `GeocodeChain` from an address key and ordered level entries. */
export function makeChain(
  options: Readonly<{
    addressKey: string;
    addressText?: string;
    levels: ReadonlyArray<{ level: number; text: string }>;
  }>,
): GeocodeChain {
  return {
    addressKey: options.addressKey,
    addressText: options.addressText ?? options.levels[0]!.text,
    levels: options.levels.map((entry) => {
      return { ...entry };
    }),
  };
}

/** Builds an empty initial `GeocodeDatasetState`. */
export function makeEmptyState(): GeocodeDatasetState {
  return { level: 0, batches: [], resultsByText: {} };
}

type HarnessOptions = {
  chains: readonly GeocodeChain[];
  payloadOverrides?: Readonly<Partial<GeocodeDatasetPayload>>;
  initialState?: GeocodeDatasetState;
  resultsByText?: ReadonlyMap<string, GeocodeLookupResult>;
  pendingPollsBeforeReady?: number;
  monthlyAllowance?: number;
  initialMonthlyUsed?: number;
  initialDailyUsed?: number;
  dailyLookupCeiling?: number;
  initialAddresses?: readonly FakeAddressRow[];
  initialSubmissions?: readonly GeocodeSubmissionRecord[];
  omitProvider?: boolean;
  omitStore?: boolean;
  providerOverrides?: Readonly<FakeProviderOptions>;
  storeHooks?: FakeGeocodeStoreHooks;
  reportProgress?: JobHandlerContext<
    GeocodeDatasetPayload,
    GeocodeDatasetState
  >["reportProgress"];
  saveState?: JobHandlerContext<
    GeocodeDatasetPayload,
    GeocodeDatasetState
  >["saveState"];
  sleep?: GeocodeDatasetDependencies["sleep"];
};

/** Wired harness for running `runGeocodeDataset` with full observability. */
export type RunGeocodeDatasetHarness = {
  payload: GeocodeDatasetPayload;
  ledger: FakeGeocodeLedger;
  fakeProvider: FakeGeocodeProvider;
  logger: RecordingLogger;
  shutdownController: AbortController;
  progressReports: Array<{ current: number; total: number }>;
  savedStates: GeocodeDatasetState[];
  waits: number[];
  getNowMs: () => number;
  setNowMs: (value: number) => void;
  advanceNowMs: (deltaMs: number) => void;
  run: () => Promise<JobHandlerOutcome>;
};

type HarnessDependenciesOptions = {
  harnessOptions: Readonly<HarnessOptions>;
  fakeProvider: FakeGeocodeProvider;
  ledger: FakeGeocodeLedger;
  sleep: GeocodeDatasetDependencies["sleep"];
  now: () => number;
  logger: RecordingLogger;
};

function _buildHarnessDependencies(
  options: Readonly<HarnessDependenciesOptions>,
): GeocodeDatasetDependencies {
  const { harnessOptions, fakeProvider, ledger } = options;
  const provider = harnessOptions.omitProvider
    ? undefined
    : fakeProvider.provider;
  return {
    provider,
    submitAuthorized:
      provider === undefined
        ? undefined
        : ({ submissionId, request }) => {
            return submitAuthorizedBatch({
              submissionId,
              request,
              provider,
              receiptSink: ledger.reconcile,
            });
          },
    dailyLookupCeiling: harnessOptions.dailyLookupCeiling ?? 2_400,
    sleep: options.sleep,
    now: options.now,
    logger: options.logger,
  };
}

function _makeDefaultHarnessJob(chainCount: number): BackgroundJob.T {
  return createTestClaimedJob({
    job: {
      datasetId: uuid<"Dataset">(DATASET_ID),
      workspaceId: uuid<"Workspace">(WORKSPACE_ID),
      progressTotal: chainCount,
    },
  }).job;
}

function _bindHarnessStore(
  options: Readonly<{
    ledger: FakeGeocodeLedger;
    shutdownController: AbortController;
  }>,
): GeocodeDatasetStore {
  return options.ledger.bindClaim({
    claimId: CLAIM_ID_A,
    onLost: () => {
      if (!options.shutdownController.signal.aborted) {
        options.shutdownController.abort(new Error("Ownership lost"));
      }
    },
  });
}

function _buildHarnessContext(
  options: Readonly<{
    harnessOptions: Readonly<HarnessOptions>;
    payload: GeocodeDatasetPayload;
    ledger: FakeGeocodeLedger;
    shutdownController: AbortController;
  }>,
): {
  context: JobHandlerContext<GeocodeDatasetPayload, GeocodeDatasetState>;
  progressReports: Array<{ current: number; total: number }>;
  savedStates: GeocodeDatasetState[];
} {
  const { harnessOptions, payload, ledger, shutdownController } = options;
  const progressReports: Array<{ current: number; total: number }> = [];
  const savedStates: GeocodeDatasetState[] = [];
  const store = _bindHarnessStore({ ledger, shutdownController });
  return {
    progressReports,
    savedStates,
    context: {
      job: _makeDefaultHarnessJob(payload.chains.length),
      payload,
      state: structuredClone(harnessOptions.initialState ?? makeEmptyState()),
      reportProgress:
        harnessOptions.reportProgress ??
        (async (progress) => {
          progressReports.push({ ...progress });
          return !shutdownController.signal.aborted;
        }),
      saveState: async (state) => {
        if (harnessOptions.saveState !== undefined) {
          await harnessOptions.saveState(state);
        } else {
          savedStates.push(structuredClone(state));
        }
        if (!shutdownController.signal.aborted) {
          ledger.recordSavedState(state);
        }
      },
      shutdownSignal: shutdownController.signal,
      ...(harnessOptions.omitStore ? {} : { geocodeStore: store }),
    },
  };
}

function _makeHarnessCollaborators(
  options: Readonly<{
    harnessOptions: Readonly<HarnessOptions>;
    payload: GeocodeDatasetPayload;
    now: () => number;
  }>,
): { ledger: FakeGeocodeLedger; fakeProvider: FakeGeocodeProvider } {
  const { harnessOptions, payload, now } = options;
  return {
    ledger: createFakeGeocodeLedger({
      payload,
      now,
      monthlyAllowance: harnessOptions.monthlyAllowance,
      initialMonthlyUsed: harnessOptions.initialMonthlyUsed,
      initialDailyUsed: harnessOptions.initialDailyUsed,
      initialAddresses: harnessOptions.initialAddresses,
      initialSubmissions: harnessOptions.initialSubmissions,
      initialResultsByText: harnessOptions.initialState?.resultsByText,
      activeClaimId: CLAIM_ID_A,
      hooks: harnessOptions.storeHooks,
    }),
    fakeProvider: createFakeGeocodeProvider({
      resultsByText: harnessOptions.resultsByText,
      pendingPollsBeforeReady: harnessOptions.pendingPollsBeforeReady,
      ...harnessOptions.providerOverrides,
    }),
  };
}

type HarnessRuntimeOptions = {
  harnessOptions: Readonly<HarnessOptions>;
  payload: GeocodeDatasetPayload;
  ledger: FakeGeocodeLedger;
  fakeProvider: FakeGeocodeProvider;
  sleep: GeocodeDatasetDependencies["sleep"];
  now: () => number;
};

type HarnessRuntime = Pick<
  RunGeocodeDatasetHarness,
  "logger" | "shutdownController" | "progressReports" | "savedStates" | "run"
>;

function _buildHarnessRuntime(
  options: Readonly<HarnessRuntimeOptions>,
): HarnessRuntime {
  const logger = createRecordingLogger();
  const shutdownController = new AbortController();
  const { context, progressReports, savedStates } = _buildHarnessContext({
    harnessOptions: options.harnessOptions,
    payload: options.payload,
    ledger: options.ledger,
    shutdownController,
  });
  const dependencies = _buildHarnessDependencies({
    harnessOptions: options.harnessOptions,
    fakeProvider: options.fakeProvider,
    ledger: options.ledger,
    sleep: options.sleep,
    now: options.now,
    logger,
  });
  return {
    logger,
    shutdownController,
    progressReports,
    savedStates,
    run: () => {
      return runGeocodeDataset({ context, dependencies });
    },
  };
}

/** Creates a complete deterministic harness around `runGeocodeDataset`. */
export function createRunGeocodeDatasetHarness(
  options: Readonly<HarnessOptions>,
): RunGeocodeDatasetHarness {
  const clock = createFakeGeocodeClock(options.sleep);
  const payload = makePayload(options.chains, options.payloadOverrides);
  const { ledger, fakeProvider } = _makeHarnessCollaborators({
    harnessOptions: options,
    payload,
    now: clock.now,
  });
  const runtime = _buildHarnessRuntime({
    harnessOptions: options,
    payload,
    ledger,
    fakeProvider,
    sleep: clock.sleep,
    now: clock.now,
  });
  return {
    payload,
    ledger,
    fakeProvider,
    ...runtime,
    waits: clock.waits,
    getNowMs: clock.now,
    setNowMs: clock.setNowMs,
    advanceNowMs: clock.advanceNowMs,
  };
}
