/**
 * Integration-style recovery tests pairing `createGeoapifyBatchProvider` with
 * `runGeocodeDataset` on wrapped level-1 payloads carrying contradictory
 * nested candidate statuses.
 */
import {
  BASE_URL,
  makeJsonResponse,
  SECRET_API_KEY,
} from "@job-server/jobHandlers/geocodeDataset/createGeoapifyBatchProvider/__tests__/createGeoapifyBatchProvider.fixtures";
import { createGeoapifyBatchProvider } from "@job-server/jobHandlers/geocodeDataset/createGeoapifyBatchProvider/createGeoapifyBatchProvider";
import {
  createRunGeocodeDatasetHarness,
  makeChain,
} from "@job-server/jobHandlers/geocodeDataset/runGeocodeDataset/__tests__/runGeocodeDataset.fixtures";
import { describe, expect, it } from "vitest";

describe("runGeocodeDataset contradictory nested candidate status recovery", () => {
  it.each([
    {
      label: "single candidate with not_found status",
      results: [{ lat: -12.04, lon: -77.04, status: "not_found" }],
    },
    {
      label: "single candidate with failed status",
      results: [{ lat: -12.04, lon: -77.04, status: "failed" }],
    },
    {
      label: "single candidate with pending status",
      results: [{ lat: -12.04, lon: -77.04, status: "pending" }],
    },
    {
      label: "valid candidate 0 followed by contradictory candidate 1",
      results: [
        { lat: -12.04, lon: -77.04, status: "ok" },
        { lat: -12.05, lon: -77.05, status: "not_found" },
      ],
    },
  ])(
    "retries once and fails closed without persisting or issuing fallback POSTs on $label",
    async ({ results }) => {
      let postCount = 0;
      let getCount = 0;
      const realProvider = createGeoapifyBatchProvider({
        apiKey: SECRET_API_KEY,
        baseUrl: BASE_URL,
        fetchFn: async (_url, init) => {
          if (init?.method === "POST") {
            postCount += 1;
            return makeJsonResponse({
              body: { id: "batch_nested_bad_status", status: "pending" },
              status: 202,
            });
          }
          getCount += 1;
          return makeJsonResponse({
            body: [{ query: { text: "Area 1" }, results }],
            status: 200,
          });
        },
      });
      const harness = createRunGeocodeDatasetHarness({
        chains: [
          makeChain({
            addressKey: "k1",
            levels: [
              { level: 1, text: "Area 1" },
              { level: 2, text: "Region 1" },
            ],
          }),
        ],
        providerOverrides: {
          submitBatch: realProvider.submitBatch,
          readBatch: realProvider.readBatch,
        },
      });

      const outcome = await harness.run();

      expect(outcome).toEqual({
        status: "failed",
        errorCode: "provider_unavailable",
        result: {
          foundCount: 0,
          notFoundCount: 0,
          lookupCount: 1,
          remainingCount: 1,
        },
      });
      expect(postCount).toBe(1);
      expect(getCount).toBe(2);
      expect(harness.ledger.addressesByKey.size).toBe(0);
      expect(harness.savedStates.at(-1)?.resultsByText).toEqual({});
    },
  );
});
