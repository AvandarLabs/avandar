/**
 * Shared test fixtures for `createGeocodeDatasetJobHandler` guard and
 * execution unit test suites.
 */
import { uuid } from "$/lib/uuid";
import {
  DATASET_ID,
  makeChain,
  makePayload,
  WORKSPACE_ID,
} from "@job-server/jobHandlers/geocodeDataset/runGeocodeDataset/__tests__/runGeocodeDataset.fixtures";
import { createFakeRpcClient } from "@job-server/jobStore/createSupabaseJobStore/__tests__/createSupabaseJobStore.fixtures";
import { createTestClaimedJob } from "@job-server/testing/createTestClaimedJob";
import { vi } from "vitest";
import type {
  GeocodeDatasetPayload,
  GeocodeDatasetStore,
} from "@job-server/jobHandlers/geocodeDataset/GeocodeDatasetJob.types";
import type { JobRunContext } from "@job-server/jobHandlers/JobHandler.types";
import type {
  JobStoreRpcClient,
} from "@job-server/jobStore/createSupabaseJobStore/createSupabaseJobStore";
import type { RecordedRpcCall } from "@job-server/jobStore/createSupabaseJobStore/__tests__/createSupabaseJobStore.fixtures";
import type { JobServerEnv } from "@job-server/readJobServerEnv/readJobServerEnv";

/** Trusted local stub base URL used across handler factory tests. */
export const STUB_BASE_URL = "http://127.0.0.1:9799";

/** Sentinel Geoapify API key checked for absence in logs and diagnostics. */
export const SENTINEL_API_KEY = "geoapify-sentinel-secret-999";

/** Sentinel address text checked for absence in logs and diagnostics. */
export const SENTINEL_ADDRESS = "Av. Larco 345, Miraflores, Lima";

/** Builds a valid `JobServerEnv` fixture with optional field overrides. */
export function makeHandlerTestEnv(
  overrides: Readonly<Partial<JobServerEnv>> = {},
): JobServerEnv {
  return {
    port: 8790,
    supabaseUrl: "http://127.0.0.1:54321",
    supabaseSecretKey: "sb_secret_example",
    jobServerSecret: "example-shared-secret-0001",
    idleExitMs: 300_000,
    geoapifyApiKey: SENTINEL_API_KEY,
    geoapifyBaseUrl: STUB_BASE_URL,
    geocodingDailyLookupCeiling: 2_400,
    ...overrides,
  };
}

/** Builds a single-chain `GeocodeDatasetPayload` for handler factory tests. */
export function makeSingleChainPayload(
  options: Readonly<{ addressKey: string; text?: string }>,
): GeocodeDatasetPayload {
  return makePayload([
    makeChain({
      addressKey: options.addressKey,
      levels: [{ level: 0, text: options.text ?? SENTINEL_ADDRESS }],
    }),
  ]);
}

/** Creates a fake `JobStoreRpcClient` that records unexpected RPC calls. */
export function makeUnusedRpcClient(): {
  calls: RecordedRpcCall[];
  client: JobStoreRpcClient;
} {
  return createFakeRpcClient(async () => {
    return { data: null, error: undefined };
  });
}

/** Builds a `JobRunContext` bound to the default test dataset and workspace. */
export function makeHandlerRunContext(
  options: Readonly<{
    chainCount: number;
    geocodeStore?: GeocodeDatasetStore;
    shutdownSignal?: AbortSignal;
  }>,
): JobRunContext {
  return {
    job: createTestClaimedJob({
      job: {
        datasetId: uuid<"Dataset">(DATASET_ID),
        workspaceId: uuid<"Workspace">(WORKSPACE_ID),
        progressTotal: options.chainCount,
      },
    }).job,
    reportProgress: vi.fn(async () => {
      return !(options.shutdownSignal?.aborted ?? false);
    }),
    saveState: vi.fn(async () => {
      return undefined;
    }),
    shutdownSignal: options.shutdownSignal ?? new AbortController().signal,
    ...(options.geocodeStore === undefined
      ? {}
      : { geocodeStore: options.geocodeStore }),
  };
}

/** Builds a JSON `Response` with the given HTTP status and body. */
export function makeJsonResponse(
  options: Readonly<{ status: number; body: unknown }>,
): Response {
  return new Response(JSON.stringify(options.body), {
    status: options.status,
    headers: { "content-type": "application/json" },
  });
}
