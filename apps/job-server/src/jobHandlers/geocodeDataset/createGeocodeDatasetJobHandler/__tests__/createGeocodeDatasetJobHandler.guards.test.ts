/**
 * Unit tests for `createGeocodeDatasetJobHandler` preparation validation,
 * missing store capability fencing, missing or blank API key handling, and
 * all-covered shortcut behavior.
 */
import { createGeocodeDatasetJobHandler } from "@job-server/jobHandlers/geocodeDataset/createGeocodeDatasetJobHandler/createGeocodeDatasetJobHandler";
import {
  makeHandlerRunContext,
  makeHandlerTestEnv,
  makeSingleChainPayload,
  makeUnusedRpcClient,
  SENTINEL_ADDRESS,
} from "@job-server/jobHandlers/geocodeDataset/createGeocodeDatasetJobHandler/__tests__/createGeocodeDatasetJobHandler.fixtures";
import { CLAIM_ID_A } from "@job-server/jobHandlers/geocodeDataset/runGeocodeDataset/__tests__/runGeocodeDataset.fixtures";
import { createFakeGeocodeLedger } from "@job-server/jobHandlers/geocodeDataset/runGeocodeDataset/__tests__/runGeocodeDataset.store.fixtures";
import { createRecordingLogger } from "@job-server/testing/createRecordingLogger";
import { describe, expect, it, vi } from "vitest";

describe("createGeocodeDatasetJobHandler guards", () => {
  it("registers under geocode_dataset and throws in prepare for malformed payload or state", () => {
    const rpc = makeUnusedRpcClient();
    const fetchFn = vi.fn<typeof fetch>();
    const handler = createGeocodeDatasetJobHandler({
      env: makeHandlerTestEnv(),
      supabaseAdminClient: rpc.client,
      logger: createRecordingLogger(),
      fetchFn,
    });

    expect(handler.jobType).toBe("geocode_dataset");
    expect(() => {
      return handler.prepare({ payload: { chains: [] }, state: {} });
    }).toThrow();
    expect(() => {
      return handler.prepare({
        payload: makeSingleChainPayload({ addressKey: "k-1" }),
        state: { level: 99, batches: [], resultsByText: {} },
      });
    }).toThrow();
    expect(fetchFn).not.toHaveBeenCalled();
    expect(rpc.calls).toEqual([]);
  });

  it("fails with geocoding_store_unavailable and zero provider or RPC calls when context.geocodeStore is absent", async () => {
    const rpc = makeUnusedRpcClient();
    const fetchFn = vi.fn<typeof fetch>();
    const handler = createGeocodeDatasetJobHandler({
      env: makeHandlerTestEnv(),
      supabaseAdminClient: rpc.client,
      logger: createRecordingLogger(),
      fetchFn,
    });

    const outcome = await handler.prepare({
      payload: makeSingleChainPayload({ addressKey: "k-1" }),
      state: {},
    })(makeHandlerRunContext({ chainCount: 1 }));

    expect(outcome).toEqual({
      status: "failed",
      errorCode: "geocoding_store_unavailable",
    });
    expect(fetchFn).not.toHaveBeenCalled();
    expect(rpc.calls).toEqual([]);
  });

  it.each([
    ["absent", undefined],
    ["blank", "   "],
  ])(
    "fails with provider_unavailable and zero spend or provider calls when GEOAPIFY_API_KEY is %s",
    async (_label, geoapifyApiKey) => {
      const rpc = makeUnusedRpcClient();
      const fetchFn = vi.fn<typeof fetch>();
      const handler = createGeocodeDatasetJobHandler({
        env: makeHandlerTestEnv({ geoapifyApiKey }),
        supabaseAdminClient: rpc.client,
        logger: createRecordingLogger(),
        fetchFn,
      });
      const payload = makeSingleChainPayload({ addressKey: "k-1" });
      const ledger = createFakeGeocodeLedger({
        payload,
        now: Date.now,
        activeClaimId: CLAIM_ID_A,
      });

      const outcome = await handler.prepare({ payload, state: {} })(
        makeHandlerRunContext({
          chainCount: 1,
          geocodeStore: ledger.bindClaim({ claimId: CLAIM_ID_A }),
        }),
      );

      expect(outcome).toEqual({
        status: "failed",
        errorCode: "provider_unavailable",
        result: {
          foundCount: 0,
          notFoundCount: 0,
          lookupCount: 0,
          remainingCount: 1,
        },
      });
      expect(fetchFn).not.toHaveBeenCalled();
      expect(rpc.calls).toEqual([]);
      expect(ledger.submissions).toEqual([]);
      expect(ledger.usageCharges).toBe(0);
      expect(ledger.events).toEqual([`inspect:${CLAIM_ID_A}`]);
    },
  );

  it("completes an all-covered run without provider or spend calls even when GEOAPIFY_API_KEY is absent", async () => {
    const rpc = makeUnusedRpcClient();
    const fetchFn = vi.fn<typeof fetch>();
    const handler = createGeocodeDatasetJobHandler({
      env: makeHandlerTestEnv({ geoapifyApiKey: undefined }),
      supabaseAdminClient: rpc.client,
      logger: createRecordingLogger(),
      fetchFn,
    });
    const payload = makeSingleChainPayload({ addressKey: "k-covered" });
    const ledger = createFakeGeocodeLedger({
      payload,
      now: Date.now,
      activeClaimId: CLAIM_ID_A,
      initialAddresses: [
        {
          addressKey: "k-covered",
          addressText: SENTINEL_ADDRESS,
          status: "found",
          source: "manual",
          latitude: -12.1219,
          longitude: -77.0297,
        },
      ],
    });

    const outcome = await handler.prepare({ payload, state: {} })(
      makeHandlerRunContext({
        chainCount: 1,
        geocodeStore: ledger.bindClaim({ claimId: CLAIM_ID_A }),
      }),
    );

    expect(outcome).toEqual({
      status: "succeeded",
      result: {
        foundCount: 1,
        notFoundCount: 0,
        lookupCount: 0,
        remainingCount: 0,
      },
    });
    expect(fetchFn).not.toHaveBeenCalled();
    expect(rpc.calls).toEqual([]);
    expect(ledger.usageCharges).toBe(0);
  });
});
