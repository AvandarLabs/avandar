/**
 * Unit tests for `createGeocodeDatasetJobHandler` synthetic batch execution,
 * per-run store isolation, signal-aware wait interruption, and late post-abort
 * receipt reconciliation through `supabaseAdminClient`.
 */
import { createGeocodeDatasetJobHandler } from "@job-server/jobHandlers/geocodeDataset/createGeocodeDatasetJobHandler/createGeocodeDatasetJobHandler";
import {
  makeHandlerRunContext,
  makeHandlerTestEnv,
  makeJsonResponse,
  makeSingleChainPayload,
  makeUnusedRpcClient,
  SENTINEL_ADDRESS,
  SENTINEL_API_KEY,
  STUB_BASE_URL,
} from "@job-server/jobHandlers/geocodeDataset/createGeocodeDatasetJobHandler/__tests__/createGeocodeDatasetJobHandler.fixtures";
import {
  CLAIM_ID_A,
  CLAIM_ID_B,
  collectUnhandledRejections,
} from "@job-server/jobHandlers/geocodeDataset/runGeocodeDataset/__tests__/runGeocodeDataset.fixtures";
import { createFakeGeocodeLedger } from "@job-server/jobHandlers/geocodeDataset/runGeocodeDataset/__tests__/runGeocodeDataset.store.fixtures";
import { createFakeRpcClient } from "@job-server/jobStore/createSupabaseJobStore/__tests__/createSupabaseJobStore.fixtures";
import { createRecordingLogger } from "@job-server/testing/createRecordingLogger";
import { describe, expect, it, vi } from "vitest";

describe("createGeocodeDatasetJobHandler execution", () => {
  it("runs a synthetic batch against the configured base URL, applies dailyLookupCeiling, and isolates per-run stores", async () => {
    const rpc = makeUnusedRpcClient();
    const logger = createRecordingLogger();
    const observedCeilings: number[] = [];
    const fetchFn = vi.fn<typeof fetch>(async (input, init) => {
      const url = new URL(String(input));
      if (init?.method === "POST") {
        expect(url.origin).toBe(STUB_BASE_URL);
        expect(url.pathname).toBe("/v1/batch/geocode/search");
        expect(url.searchParams.get("apiKey")).toBe(SENTINEL_API_KEY);
        expect(url.searchParams.get("filter")).toBe("countrycode:pe");
        expect(url.searchParams.get("lang")).toBe("es");
        expect(url.searchParams.get("priority")).toBeNull();
        return makeJsonResponse({ status: 202, body: { id: "batch_stub_1" } });
      }
      expect(url.searchParams.get("id")).toBe("batch_stub_1");
      expect(url.searchParams.get("format")).toBe("json");
      expect(url.searchParams.get("apiKey")).toBe(SENTINEL_API_KEY);
      return makeJsonResponse({
        status: 200,
        body: [
          {
            query: { text: SENTINEL_ADDRESS },
            lat: -12.1219,
            lon: -77.0297,
            formatted: "Av. Larco 345, Miraflores, Peru",
            rank: { confidence: 0.95 },
            result_type: "building",
          },
        ],
      });
    });
    const handler = createGeocodeDatasetJobHandler({
      env: makeHandlerTestEnv({ geocodingDailyLookupCeiling: 777 }),
      supabaseAdminClient: rpc.client,
      logger,
      fetchFn,
    });
    const payloadA = makeSingleChainPayload({ addressKey: "k-run-a" });
    const ledgerA = createFakeGeocodeLedger({
      payload: payloadA,
      now: Date.now,
      activeClaimId: CLAIM_ID_A,
      hooks: {
        onReserve: (params) => {
          observedCeilings.push(params.dailyCeiling);
          return undefined;
        },
        onAuthorize: (params) => {
          observedCeilings.push(params.dailyCeiling);
          return undefined;
        },
      },
    });
    const outcomeA = await handler.prepare({ payload: payloadA, state: {} })(
      makeHandlerRunContext({
        chainCount: 1,
        geocodeStore: ledgerA.bindClaim({ claimId: CLAIM_ID_A }),
      }),
    );

    const payloadB = makeSingleChainPayload({
      addressKey: "k-run-b",
      text: "Plaza de Armas, Cusco",
    });
    const ledgerB = createFakeGeocodeLedger({
      payload: payloadB,
      now: Date.now,
      activeClaimId: CLAIM_ID_B,
      initialAddresses: [
        {
          addressKey: "k-run-b",
          addressText: "Plaza de Armas, Cusco",
          status: "found",
          source: "provider",
          latitude: -13.5167,
          longitude: -71.9788,
        },
      ],
    });
    const outcomeB = await handler.prepare({ payload: payloadB, state: {} })(
      makeHandlerRunContext({
        chainCount: 1,
        geocodeStore: ledgerB.bindClaim({ claimId: CLAIM_ID_B }),
      }),
    );

    expect(outcomeA).toEqual({
      status: "succeeded",
      result: {
        foundCount: 1,
        notFoundCount: 0,
        lookupCount: 1,
        remainingCount: 0,
      },
    });
    expect(outcomeB).toEqual({
      status: "succeeded",
      result: {
        foundCount: 1,
        notFoundCount: 0,
        lookupCount: 0,
        remainingCount: 0,
      },
    });
    expect(observedCeilings).toEqual([777, 777]);
    expect(fetchFn).toHaveBeenCalledTimes(2);
    expect(ledgerA.addressesByKey.get("k-run-a")?.status).toBe("found");
    expect(ledgerB.events).toEqual([`inspect:${CLAIM_ID_B}`]);
    const serializedLogs = JSON.stringify(logger.entries);
    expect(serializedLogs).not.toContain(SENTINEL_API_KEY);
    expect(serializedLogs).not.toContain(SENTINEL_ADDRESS);
  });

  it("aborts the signal-aware poll sleep immediately when shutdownSignal fires", async () => {
    const rpc = makeUnusedRpcClient();
    const shutdownController = new AbortController();
    const fetchFn = vi.fn<typeof fetch>(async (_input, init) => {
      if (init?.method === "POST") {
        return makeJsonResponse({
          status: 202,
          body: { id: "batch_pending_1" },
        });
      }
      setTimeout(() => {
        shutdownController.abort();
      }, 20);
      return makeJsonResponse({ status: 202, body: { status: "pending" } });
    });
    const handler = createGeocodeDatasetJobHandler({
      env: makeHandlerTestEnv(),
      supabaseAdminClient: rpc.client,
      logger: createRecordingLogger(),
      fetchFn,
    });
    const payload = makeSingleChainPayload({ addressKey: "k-abort-sleep" });
    const ledger = createFakeGeocodeLedger({
      payload,
      now: Date.now,
      activeClaimId: CLAIM_ID_A,
    });

    const startedAt = Date.now();
    const outcomePromise = handler.prepare({ payload, state: {} })(
      makeHandlerRunContext({
        chainCount: 1,
        geocodeStore: ledger.bindClaim({ claimId: CLAIM_ID_A }),
        shutdownSignal: shutdownController.signal,
      }),
    );
    const rejections = await collectUnhandledRejections(async () => {
      await outcomePromise;
    });
    const outcome = await outcomePromise;

    expect(outcome).toEqual({ status: "cancelled" });
    expect(Date.now() - startedAt).toBeLessThan(1_500);
    expect(rejections).toEqual([]);
  });

  it("reconciles a late post-abort acceptance through supabaseAdminClient without exposing reconciliation on context", async () => {
    const postDeferred = Promise.withResolvers<Response>();
    const reconcileDeferred = Promise.withResolvers<void>();
    const rpc = createFakeRpcClient(async (call) => {
      if (call.functionName === "geocoding_submissions__reconcile") {
        reconcileDeferred.resolve();
        return {
          data: {
            kind: "accepted",
            batchId: "batch_late_receipt",
            deadlineAt: new Date(Date.now() + 30 * 60_000).toISOString(),
            lookupCount: 1,
          },
          error: undefined,
        };
      }
      return { data: null, error: undefined };
    });
    const shutdownController = new AbortController();
    const fetchFn = vi.fn<typeof fetch>(() => {
      queueMicrotask(() => {
        shutdownController.abort();
      });
      return postDeferred.promise;
    });
    const handler = createGeocodeDatasetJobHandler({
      env: makeHandlerTestEnv(),
      supabaseAdminClient: rpc.client,
      logger: createRecordingLogger(),
      fetchFn,
    });
    const payload = makeSingleChainPayload({ addressKey: "k-late-receipt" });
    const ledger = createFakeGeocodeLedger({
      payload,
      now: Date.now,
      activeClaimId: CLAIM_ID_A,
    });
    const context = makeHandlerRunContext({
      chainCount: 1,
      geocodeStore: ledger.bindClaim({ claimId: CLAIM_ID_A }),
      shutdownSignal: shutdownController.signal,
    });

    const outcome = await handler.prepare({ payload, state: {} })(context);
    expect(outcome).toEqual({ status: "cancelled" });

    postDeferred.resolve(
      makeJsonResponse({ status: 202, body: { id: "batch_late_receipt" } }),
    );
    await reconcileDeferred.promise;

    expect(Object.keys(context)).not.toContain("reconcileGeocodeSubmission");
    expect(rpc.calls).toHaveLength(1);
    expect(rpc.calls[0]?.functionName).toBe("geocoding_submissions__reconcile");
    expect(rpc.calls[0]?.args).toEqual({
      p_submission_id: ledger.submissions[0]!.submissionId,
      p_verdict: "accepted",
      p_batch_id: "batch_late_receipt",
    });
  });
});
