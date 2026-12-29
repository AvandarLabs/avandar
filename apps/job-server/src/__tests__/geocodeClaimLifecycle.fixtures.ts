import { createJobHandlerRegistry } from "@job-server/jobHandlers/createJobHandlerRegistry/createJobHandlerRegistry";
import { GeocodeDatasetJobParsers } from "@job-server/jobHandlers/geocodeDataset/GeocodeDatasetJobParsers/GeocodeDatasetJobParsers";
import {
  CLAIM_ID_A,
  CLAIM_ID_B,
  createFakeGeocodeProvider,
  DATASET_ID,
  makeChain,
  makeFoundLookup,
  makePayload,
  WORKSPACE_ID,
} from "@job-server/jobHandlers/geocodeDataset/runGeocodeDataset/__tests__/runGeocodeDataset.fixtures";
import { createFakeGeocodeLedger } from "@job-server/jobHandlers/geocodeDataset/runGeocodeDataset/__tests__/runGeocodeDataset.store.fixtures";
import { runGeocodeDataset } from "@job-server/jobHandlers/geocodeDataset/runGeocodeDataset/runGeocodeDataset";
import { submitAuthorizedBatch } from "@job-server/jobHandlers/geocodeDataset/submitAuthorizedBatch/submitAuthorizedBatch";
import { registerJobHandler } from "@job-server/jobHandlers/registerJobHandler/registerJobHandler";
import { createFakeJobStore } from "@job-server/testing/createFakeJobStore";
import { createRecordingLogger } from "@job-server/testing/createRecordingLogger";
import { createTestClaimedJob } from "@job-server/testing/createTestClaimedJob";
import { runClaimedJob } from "@job-server/workLoop/runClaimedJob/runClaimedJob";
import { HEARTBEAT_INTERVAL_MS } from "@job-server/workLoop/workLoop.constants";
import { expect } from "vitest";
/**
 * Shared test harness builders and privacy assertions for
 * `geocodeClaimLifecycle.integration.test.ts`.
 */
import { uuid } from "$/lib/uuid";
import type { JobHandlerRegistry } from "@job-server/jobHandlers/createJobHandlerRegistry/createJobHandlerRegistry";
import type { GeocodeBatchProvider } from "@job-server/jobHandlers/geocodeDataset/GeocodeBatchProvider.types";
import type {
  GeocodeDatasetPayload,
  GeocodeDatasetState,
} from "@job-server/jobHandlers/geocodeDataset/GeocodeDatasetJob.types";
import type { FakeGeocodeProvider } from "@job-server/jobHandlers/geocodeDataset/runGeocodeDataset/__tests__/runGeocodeDataset.fixtures";
import type {
  FakeGeocodeLedger,
  FakeGeocodeStoreHooks,
} from "@job-server/jobHandlers/geocodeDataset/runGeocodeDataset/__tests__/runGeocodeDataset.store.fixtures";
import type { ClaimedJob } from "@job-server/jobStore/JobStore.types";
import type { FakeJobStore } from "@job-server/testing/createFakeJobStore";
import type { RecordingLogger } from "@job-server/testing/createRecordingLogger";

/** Sentinel address text verified absent from logs and job outcomes. */
export const SENTINEL_ADDRESS = "Av. Secreta 742, Miraflores";

/** Sentinel address key verified absent from logs and job outcomes. */
export const SENTINEL_KEY = "sentinel-key-742|miraflores";

/** Sentinel matched label verified absent from logs and job outcomes. */
export const SENTINEL_LABEL = "Sentinel Label 742, Peru";

type LifecycleSetupOptions = {
  payload?: GeocodeDatasetPayload;
  claimId?: string;
  attemptCount?: number;
  submitBatch?: GeocodeBatchProvider["submitBatch"];
  readBatch?: GeocodeBatchProvider["readBatch"];
  hooks?: FakeGeocodeStoreHooks;
};

/**
 * Wired claim, fake job store, fake ledger, fake provider, logger, registry,
 * and runner helper returned by `createClaimLifecycleHarness`.
 */
export type ClaimLifecycleHarness = {
  payload: GeocodeDatasetPayload;
  claim: ClaimedJob;
  ledger: FakeGeocodeLedger;
  fakeProvider: FakeGeocodeProvider;
  jobStore: FakeJobStore;
  logger: RecordingLogger;
  registry: JobHandlerRegistry;
  runClaim: (
    runOptions?: Readonly<{
      claimedJob?: ClaimedJob;
      shutdownSignal?: AbortSignal;
    }>,
  ) => Promise<void>;
};

function _sleepWithTimer(
  options: Readonly<{ milliseconds: number; signal: AbortSignal }>,
): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    if (options.signal.aborted) {
      reject(new DOMException("Aborted", "AbortError"));
      return;
    }
    const timer = setTimeout(() => {
      options.signal.removeEventListener("abort", onAbort);
      resolve();
    }, options.milliseconds);
    const onAbort = () => {
      clearTimeout(timer);
      reject(new DOMException("Aborted", "AbortError"));
    };
    options.signal.addEventListener("abort", onAbort, { once: true });
  });
}

function _buildDefaultSentinelPayload(): GeocodeDatasetPayload {
  return makePayload([
    makeChain({
      addressKey: SENTINEL_KEY,
      levels: [{ level: 0, text: SENTINEL_ADDRESS }],
    }),
  ]);
}

type LifecycleCollaborators = Pick<
  ClaimLifecycleHarness,
  "ledger" | "fakeProvider" | "claim" | "jobStore" | "logger"
>;

function _makeDefaultProvider(
  setup: Readonly<LifecycleSetupOptions>,
): FakeGeocodeProvider {
  const sentinelLookup = makeFoundLookup(SENTINEL_ADDRESS, {
    label: SENTINEL_LABEL,
  });
  return createFakeGeocodeProvider({
    resultsByText: new Map([[SENTINEL_ADDRESS, sentinelLookup]]),
    submitBatch: setup.submitBatch,
    readBatch: setup.readBatch,
  });
}

function _buildLifecycleCollaborators(
  options: Readonly<{
    setup: Readonly<LifecycleSetupOptions>;
    payload: GeocodeDatasetPayload;
    claimId: string;
  }>,
): LifecycleCollaborators {
  const { setup, payload, claimId } = options;
  const ledger = createFakeGeocodeLedger({
    payload,
    now: Date.now,
    activeClaimId: claimId,
    hooks: setup.hooks,
  });
  const fakeProvider = _makeDefaultProvider(setup);
  const claim = makeGeocodeClaim({
    payload,
    claimId,
    attemptCount: setup.attemptCount,
  });
  const jobStore = createFakeJobStore([claim], {
    bindGeocodeRun: ({ claimId: boundClaimId, onLost }) => {
      return ledger.bindClaim({ claimId: boundClaimId, onLost });
    },
  });
  const baseSaveState = jobStore.saveState;
  jobStore.saveState = async (saveOptions) => {
    await baseSaveState(saveOptions);
    if (
      saveOptions.claimId === ledger.activeClaimId &&
      !ledger.isPayloadDeleted
    ) {
      ledger.recordSavedState(
        GeocodeDatasetJobParsers.parseState(saveOptions.state),
      );
    }
  };
  return {
    ledger,
    fakeProvider,
    claim,
    jobStore,
    logger: createRecordingLogger(),
  };
}

/** Builds a claimed `geocode_dataset` job fixture for lifecycle tests. */
export function makeGeocodeClaim(
  options: Readonly<{
    payload: GeocodeDatasetPayload;
    claimId: string;
    state?: unknown;
    attemptCount?: number;
  }>,
): ClaimedJob {
  return createTestClaimedJob({
    claimId: options.claimId,
    payload: options.payload,
    state: options.state ?? {},
    job: {
      attemptCount: options.attemptCount ?? 1,
      datasetId: uuid<"Dataset">(DATASET_ID),
      workspaceId: uuid<"Workspace">(WORKSPACE_ID),
      jobType: "geocode_dataset",
      progressTotal: options.payload.chains.length,
    },
  });
}

/**
 * Registers `runGeocodeDataset` wired to `submitAuthorizedBatch` and the fake
 * clock for lifecycle integration tests.
 */
export function makeGeocodeLifecycleRegistry(
  options: Readonly<{
    provider: GeocodeBatchProvider;
    ledger: FakeGeocodeLedger;
    logger: RecordingLogger;
  }>,
): JobHandlerRegistry {
  return createJobHandlerRegistry([
    registerJobHandler<GeocodeDatasetPayload, GeocodeDatasetState>({
      jobType: "geocode_dataset",
      parsePayload: GeocodeDatasetJobParsers.parsePayload,
      parseState: GeocodeDatasetJobParsers.parseState,
      run: (context) => {
        return runGeocodeDataset({
          context,
          dependencies: {
            provider: options.provider,
            submitAuthorized: ({ submissionId, request }) => {
              return submitAuthorizedBatch({
                submissionId,
                request,
                provider: options.provider,
                receiptSink: options.ledger.reconcile,
              });
            },
            dailyLookupCeiling: 2_400,
            sleep: _sleepWithTimer,
            now: Date.now,
            logger: options.logger,
          },
        });
      },
    }),
  ]);
}

/**
 * Builds a wired claim, fake job store, fake ledger, fake provider, logger,
 * and `runClaim` helper for `geocodeClaimLifecycle.integration.test.ts`.
 */
export function createClaimLifecycleHarness(
  options: Readonly<LifecycleSetupOptions> = {},
): ClaimLifecycleHarness {
  const payload = options.payload ?? _buildDefaultSentinelPayload();
  const claimId = options.claimId ?? CLAIM_ID_A;
  const { ledger, fakeProvider, claim, jobStore, logger } =
    _buildLifecycleCollaborators({ setup: options, payload, claimId });
  const registry = makeGeocodeLifecycleRegistry({
    provider: fakeProvider.provider,
    ledger,
    logger,
  });
  return {
    payload,
    claim,
    ledger,
    fakeProvider,
    jobStore,
    logger,
    registry,
    runClaim: (runOptions) => {
      return runClaimedJob({
        claimedJob: runOptions?.claimedJob ?? claim,
        handlerRegistry: registry,
        jobStore,
        logger,
        shutdownSignal:
          runOptions?.shutdownSignal ?? new AbortController().signal,
        heartbeatIntervalMs: HEARTBEAT_INTERVAL_MS,
      });
    },
  };
}

/**
 * Asserts that no sentinel address data or claim tokens leaked into logs,
 * states, or job outcomes.
 */
export function expectNoSensitiveLifecycleLeaks(
  options: Readonly<{ logger: RecordingLogger; jobStore: FakeJobStore }>,
): void {
  const logs = JSON.stringify(options.logger.entries);
  const outcomes = JSON.stringify(
    options.jobStore.finishedJobs.map((entry) => {
      return entry.outcome;
    }),
  );
  const states = JSON.stringify([
    ...options.jobStore.savedStates.map((entry) => {
      return entry.state;
    }),
    ...options.jobStore.releasedJobs.map((entry) => {
      return entry.state;
    }),
  ]);
  [
    SENTINEL_ADDRESS,
    SENTINEL_KEY,
    SENTINEL_LABEL,
    CLAIM_ID_A,
    CLAIM_ID_B,
  ].forEach((sentinel) => {
    expect(logs).not.toContain(sentinel);
    expect(outcomes).not.toContain(sentinel);
  });
  expect(states).not.toContain(CLAIM_ID_A);
  expect(states).not.toContain(CLAIM_ID_B);
}
