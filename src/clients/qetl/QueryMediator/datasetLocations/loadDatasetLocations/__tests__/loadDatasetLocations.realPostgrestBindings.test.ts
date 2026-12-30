/**
 * Integration tests driving real `@supabase/supabase-js` `PostgrestClient`
 * responses through `createSupabaseCrudClient` (same binding-read path as
 * `DatasetGeocodingBindingClient`), `CatalogReads`, and `loadDatasetLocations`.
 */

import { createSupabaseCrudClient } from "@avandar/clients";
import { createClient } from "@supabase/supabase-js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DatasetGeocodingBindingParsers } from "$/models/datasets/DatasetGeocodingBinding/DatasetGeocodingBinding";
import {
  makeFoundLocationForTest,
  makeLocatedColumnsForTest,
  makeLocationSettingsForTest,
} from "@/clients/qetl/QueryMediator/__tests__/datasetLocations.fixtures";
import { CatalogReads } from "@/clients/qetl/QueryMediator/CatalogReads/CatalogReads";
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import {
  isLocationAuthDeniedError,
  LocationAuthDeniedError,
} from "@/clients/qetl/QueryMediator/CatalogReads/LocationSnapshots/LocationSnapshots";
import {
  BOUND_DATASET_ID,
  createDeferred,
  createLocationCatalogTestHarness,
  makeSecondBoundDatasetFixture,
  SECOND_BOUND_DATASET_ID,
  spyConsoleForLeaks,
} from "@/clients/qetl/QueryMediator/datasetLocations/loadDatasetLocations/__tests__/loadDatasetLocations.fixtures";
import { loadDatasetLocations } from "@/clients/qetl/QueryMediator/datasetLocations/loadDatasetLocations/loadDatasetLocations";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetGeocodingBinding } from "$/models/datasets/DatasetGeocodingBinding/DatasetGeocodingBinding";
import type { Database } from "$/types/database.types";
import type { LocationCatalogTestHarness } from "@/clients/qetl/QueryMediator/datasetLocations/loadDatasetLocations/__tests__/loadDatasetLocations.fixtures";

let harness: LocationCatalogTestHarness;

beforeEach(() => {
  harness = createLocationCatalogTestHarness();
});

afterEach(async () => {
  vi.useRealTimers();
  await harness.cleanup();
});

function _toBindingDbRow(
  binding: Readonly<DatasetGeocodingBinding.T>,
): DatasetGeocodingBinding.T<"DBRead"> {
  return {
    id: binding.id,
    workspace_id: binding.workspaceId,
    dataset_id: binding.datasetId,
    address_column_ids: [...binding.addressColumnIds],
    consented_at: binding.consentedAt,
    consented_by: binding.consentedBy,
    country_code: binding.countryCode,
    language: binding.language,
    latitude_column_id: binding.latitudeColumnId,
    longitude_column_id: binding.longitudeColumnId,
    match_column_id: binding.matchColumnId,
    created_at: binding.createdAt,
    updated_at: binding.updatedAt,
  };
}

function _createRealBindingReader(fetchStub: typeof fetch) {
  const dbClient = createClient<Database>(
    "http://localhost:54321",
    "test-anon-key",
    {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { fetch: fetchStub },
    },
  );
  const crudClient = createSupabaseCrudClient({
    modelName: "DatasetGeocodingBinding",
    tableName: "datasets__geocoding_bindings",
    dbTablePrimaryKey: "id",
    parsers: DatasetGeocodingBindingParsers,
    dbClient,
  });
  return (params: Readonly<{ datasetId: Dataset.Id }>) => {
    return crudClient.getOne({
      where: { dataset_id: { eq: params.datasetId } },
    });
  };
}

function _extractDatasetIdFromUrl(url: string): string | undefined {
  const match = /dataset_id=eq\.([0-9a-f-]+)/i.exec(url);
  return match?.[1];
}

function _flushMacrotask(): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, 0);
  });
}

describe("loadDatasetLocations real PostgrestClient binding reads", () => {
  it.each([
    [
      "cold HTTP 401 JSON without code",
      401,
      JSON.stringify({ message: "Unauthorized 221B Secret St" }),
      "application/json",
      "cold",
    ],
    [
      "cold HTTP 403 JSON without code",
      403,
      JSON.stringify({ message: "Forbidden 221B Secret St" }),
      "application/json",
      "cold",
    ],
    ["cold HTTP 401 plain text", 401, "Unauthorized", "text/plain", "cold"],
    ["cold HTTP 403 empty body", 403, "", "text/plain", "cold"],
    [
      "warm HTTP 401 JSON without code",
      401,
      JSON.stringify({ message: "Unauthorized 221B Secret St" }),
      "application/json",
      "warm",
    ],
    [
      "warm HTTP 403 JSON without code",
      403,
      JSON.stringify({ message: "Forbidden 221B Secret St" }),
      "application/json",
      "warm",
    ],
  ] as const)(
    "aborts, halts siblings, and revokes scope on real Postgrest binding %s",
    async (_label, status, body, contentType, path) => {
      const logSpy = spyConsoleForLeaks();
      const bindingOne = makeLocationSettingsForTest({
        datasetId: BOUND_DATASET_ID,
      });
      const secondFixture = makeSecondBoundDatasetFixture();
      const columns = [
        ...makeLocatedColumnsForTest({ datasetId: BOUND_DATASET_ID }),
        ...secondFixture.columns,
      ];
      const rowOne = makeFoundLocationForTest({ datasetId: BOUND_DATASET_ID });
      let denyPrimary = path === "cold";
      let siblingBindingRequested = false;
      const deferredSiblingResponse = createDeferred<Response>();

      const readBinding = _createRealBindingReader(async (input) => {
        const requestedId = _extractDatasetIdFromUrl(String(input));
        if (requestedId === BOUND_DATASET_ID) {
          if (denyPrimary) {
            return new Response(body, {
              status,
              headers: { "content-type": contentType },
            });
          }
          return new Response(JSON.stringify([_toBindingDbRow(bindingOne)]), {
            status: 200,
            headers: { "content-type": "application/json" },
          });
        }
        siblingBindingRequested = true;
        return await deferredSiblingResponse.promise;
      });
      CatalogReads.setDependenciesForTest({
        getGeocodingBindingByDatasetId: readBinding,
      });
      harness.getFoundMock.mockImplementation(async ({ datasetId }) => {
        harness.foundCalls.push(datasetId);
        return [rowOne];
      });

      if (path === "warm") {
        const warm = await loadDatasetLocations({
          tickets: {
            [BOUND_DATASET_ID]: harness.captureTicket(BOUND_DATASET_ID),
          },
          columns,
        });
        expect(warm.stateByDatasetId[BOUND_DATASET_ID]).toBe("ready");
        harness.foundCalls.length = 0;
        harness.getFoundMock.mockClear();
        denyPrimary = true;
        vi.spyOn(Date, "now").mockReturnValue(Date.now() + 7 * 60 * 1000);
      }

      const primaryTicket = harness.captureTicket(BOUND_DATASET_ID);
      const siblingTicket = harness.captureTicket(SECOND_BOUND_DATASET_ID);
      const genBefore = LocationReadScope.getSessionGeneration();
      const epochBefore = LocationReadScope.getDatasetEpoch(BOUND_DATASET_ID);
      const siblingEpoch = LocationReadScope.getDatasetEpoch(
        SECOND_BOUND_DATASET_ID,
      );

      const pending = loadDatasetLocations({
        tickets: {
          [BOUND_DATASET_ID]: primaryTicket,
          [SECOND_BOUND_DATASET_ID]: siblingTicket,
        },
        columns,
      });
      pending.catch(() => {});
      await _flushMacrotask();
      deferredSiblingResponse.resolve(
        new Response(JSON.stringify([_toBindingDbRow(secondFixture.binding)]), {
          status: 200,
          headers: { "content-type": "application/json" },
        }),
      );
      await _flushMacrotask();
      const thrown = await pending.catch((error: unknown) => {
        return error;
      });

      expect(isLocationAuthDeniedError(thrown)).toBe(true);
      expect(thrown).toBeInstanceOf(LocationAuthDeniedError);
      expect(thrown).toMatchObject({
        message: "Failed to read location settings",
        status,
      });
      expect(thrown).not.toHaveProperty("cause");
      expect(thrown).not.toHaveProperty("details");
      expect(thrown).not.toHaveProperty("hint");
      expect(JSON.stringify(thrown)).not.toContain("221B");
      expect(siblingBindingRequested).toBe(true);
      expect(harness.foundCalls).toEqual([]);
      expect(harness.getFoundMock).not.toHaveBeenCalled();
      expect(LocationReadScope.isCurrent(primaryTicket)).toBe(false);
      expect(logSpy.getRecordedText()).toBe("");
      if (status === 401) {
        expect(LocationReadScope.getSessionGeneration()).toBeGreaterThan(
          genBefore,
        );
        expect(LocationReadScope.isCurrent(siblingTicket)).toBe(false);
      } else {
        expect(LocationReadScope.getSessionGeneration()).toBe(genBefore);
        expect(
          LocationReadScope.getDatasetEpoch(BOUND_DATASET_ID),
        ).toBeGreaterThan(epochBefore);
        expect(LocationReadScope.getDatasetEpoch(SECOND_BOUND_DATASET_ID)).toBe(
          siblingEpoch,
        );
      }
    },
  );

  it("degrades locally on real Postgrest HTTP 500 and reuses warm binding snapshot on offline fetch rejection", async () => {
    vi.useFakeTimers();
    const bindingOne = makeLocationSettingsForTest({
      datasetId: BOUND_DATASET_ID,
    });
    const secondFixture = makeSecondBoundDatasetFixture();
    const columns = [
      ...makeLocatedColumnsForTest({ datasetId: BOUND_DATASET_ID }),
      ...secondFixture.columns,
    ];
    const rowOne = makeFoundLocationForTest({ datasetId: BOUND_DATASET_ID });
    let online = true;

    const readBinding = _createRealBindingReader(async (input) => {
      if (!online) {
        throw new TypeError("Failed to fetch");
      }
      const requestedId = _extractDatasetIdFromUrl(String(input));
      if (requestedId === SECOND_BOUND_DATASET_ID) {
        return new Response(
          JSON.stringify({ message: "Internal Server Error" }),
          { status: 500, headers: { "content-type": "application/json" } },
        );
      }
      return new Response(JSON.stringify([_toBindingDbRow(bindingOne)]), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    });
    CatalogReads.setDependenciesForTest({
      isOnline: () => {
        return online;
      },
      getGeocodingBindingByDatasetId: readBinding,
    });
    harness.getFoundMock.mockResolvedValue([rowOne]);

    const degraded = await loadDatasetLocations({
      tickets: {
        [BOUND_DATASET_ID]: harness.captureTicket(BOUND_DATASET_ID),
        [SECOND_BOUND_DATASET_ID]: harness.captureTicket(
          SECOND_BOUND_DATASET_ID,
        ),
      },
      columns,
    });
    expect(degraded.stateByDatasetId).toEqual({
      [BOUND_DATASET_ID]: "ready",
      [SECOND_BOUND_DATASET_ID]: "unread-settings",
    });

    online = false;
    await vi.advanceTimersByTimeAsync(7 * 60 * 1000);
    const pendingWarmOffline = loadDatasetLocations({
      tickets: { [BOUND_DATASET_ID]: harness.captureTicket(BOUND_DATASET_ID) },
      columns,
    });
    await vi.runAllTimersAsync();
    const warmOffline = await pendingWarmOffline;
    expect(warmOffline.stateByDatasetId[BOUND_DATASET_ID]).toBe("ready");
    expect(warmOffline.bindingByDatasetId[BOUND_DATASET_ID]).toEqual(
      bindingOne,
    );
  });
});
