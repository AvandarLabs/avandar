/**
 * Registry tests for `JOB_HANDLER_FACTORIES`, verifying startup wiring and
 * single `geocode_dataset` handler registration.
 */
import { prop } from "@avandar/utils";
import { uuid } from "$/lib/uuid";
import { createJobHandlerRegistry } from "@job-server/jobHandlers/createJobHandlerRegistry/createJobHandlerRegistry";
import {
  CLAIM_ID_A,
  DATASET_ID,
  makeChain,
  makePayload,
  WORKSPACE_ID,
} from "@job-server/jobHandlers/geocodeDataset/runGeocodeDataset/__tests__/runGeocodeDataset.fixtures";
import { createFakeGeocodeLedger } from "@job-server/jobHandlers/geocodeDataset/runGeocodeDataset/__tests__/runGeocodeDataset.store.fixtures";
import { JOB_HANDLER_FACTORIES } from "@job-server/jobHandlers/jobHandlers";
import { createJobServerSupabaseClient } from "@job-server/supabase/createJobServerSupabaseClient";
import { createRecordingLogger } from "@job-server/testing/createRecordingLogger";
import { createTestClaimedJob } from "@job-server/testing/createTestClaimedJob";
import { describe, expect, it, vi } from "vitest";
import type { JobServerEnv } from "@job-server/readJobServerEnv/readJobServerEnv";

function _makeStartupEnv(
  overrides: Readonly<Partial<JobServerEnv>> = {},
): JobServerEnv {
  return {
    port: 8790,
    supabaseUrl: "http://127.0.0.1:54321",
    supabaseSecretKey: "sb_secret_example",
    jobServerSecret: "example-shared-secret-0001",
    idleExitMs: 300_000,
    geoapifyApiKey: undefined,
    geoapifyBaseUrl: "https://api.geoapify.com",
    geocodingDailyLookupCeiling: 2_400,
    ...overrides,
  };
}

describe("JOB_HANDLER_FACTORIES", () => {
  it("registers geocode_dataset once via createJobHandlerRegistry even without GEOAPIFY_API_KEY", async () => {
    const env = _makeStartupEnv();
    const supabaseAdminClient = createJobServerSupabaseClient(env);
    const logger = createRecordingLogger();

    const registeredHandlers = JOB_HANDLER_FACTORIES.map((createJobHandler) => {
      return createJobHandler({ env, supabaseAdminClient, logger });
    });
    const registry = createJobHandlerRegistry(registeredHandlers);
    const geocodeHandler = registry.get("geocode_dataset");

    expect(JOB_HANDLER_FACTORIES).toHaveLength(1);
    expect(registeredHandlers.map(prop("jobType"))).toEqual([
      "geocode_dataset",
    ]);
    expect(geocodeHandler?.jobType).toBe("geocode_dataset");

    const payload = makePayload([
      makeChain({
        addressKey: "k-registry-covered",
        levels: [{ level: 0, text: "Av. Pardo 100, Lima" }],
      }),
    ]);
    const ledger = createFakeGeocodeLedger({
      payload,
      now: Date.now,
      activeClaimId: CLAIM_ID_A,
      initialAddresses: [
        {
          addressKey: "k-registry-covered",
          addressText: "Av. Pardo 100, Lima",
          status: "found",
          source: "provider",
          latitude: -12.119,
          longitude: -77.031,
        },
      ],
    });
    const outcome = await geocodeHandler!.prepare({ payload, state: {} })({
      job: createTestClaimedJob({
        job: {
          datasetId: uuid<"Dataset">(DATASET_ID),
          workspaceId: uuid<"Workspace">(WORKSPACE_ID),
          progressTotal: 1,
        },
      }).job,
      reportProgress: vi.fn(async () => {
        return true;
      }),
      saveState: vi.fn(async () => {
        return undefined;
      }),
      shutdownSignal: new AbortController().signal,
      geocodeStore: ledger.bindClaim({ claimId: CLAIM_ID_A }),
    });

    expect(outcome).toEqual({
      status: "succeeded",
      result: {
        foundCount: 1,
        notFoundCount: 0,
        lookupCount: 0,
        remainingCount: 0,
      },
    });
  });
});
