/**
 * Integration tests for which access ends when the server refuses a read that
 * loads, converts, or publishes one dataset. Every request is sent by a real
 * Supabase client. Only the network and the session are stubbed.
 */

import { createClient } from "@supabase/supabase-js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AvaSupabase } from "$/db/supabase/AvaSupabase";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { LocalDatasetClient } from "@/clients/datasets/LocalDatasetClient/LocalDatasetClient";
import { GoogleSheetDatasetProxy } from "@/clients/google/GoogleSheetDatasetProxy/GoogleSheetDatasetProxy";
import { LOCATED_DATASET_ID } from "@/clients/qetl/QueryMediator/__tests__/datasetLocations.fixtures";
import {
  getRequestedResource,
  installRefusedHttpReadsHarness,
  LIVE_SOURCE,
  makeJsonResponse,
  makeRefusingFetch,
  settleWithRetries,
  STORED_PARQUET,
  teardownRefusedHttpReadsHarness,
} from "@/clients/qetl/QueryMediator/__tests__/refusedHttpReads.fixtures";
import {
  ACQUIRE_ARGS,
  REPORTED_READS,
  OPTIONAL_READS,
} from "@/clients/qetl/QueryMediator/__tests__/refusedSourceReads.cases.fixtures";
import { ROWS_BY_TABLE } from "@/clients/qetl/QueryMediator/__tests__/refusedSourceReads.rows.fixtures";
import {
  captureCatalogTestTicket,
  catchRejection,
  createDeferred,
} from "@/clients/qetl/QueryMediator/CatalogReads/__tests__/catalogReadsTestHarness";
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { OTHER_DATASET_ID } from "@/clients/qetl/QueryMediator/datasetLocations/collectAddressChains/__tests__/collectAddressChains.fixtures";
import { getRelationSources } from "@/clients/qetl/QueryMediator/getRelationSources";
import { createDatasetParquetWrapper } from "@/clients/qetl/wrappers/DatasetParquetWrapper/DatasetParquetWrapper";
import type { HttpAnswer } from "@/clients/qetl/QueryMediator/__tests__/refusedHttpReads.fixtures";
import type { ReadCase } from "@/clients/qetl/QueryMediator/__tests__/refusedSourceReads.cases.fixtures";
import type { Session } from "@supabase/supabase-js";

const { fetchMock } = vi.hoisted(() => {
  return { fetchMock: vi.fn<typeof fetch>() };
});

vi.mock("$/db/supabase/AvaSupabase", () => {
  const dbClient = createClient("http://localhost:54321", "test-anon-key", {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      fetch: (...args: Parameters<typeof fetch>) => {
        return fetchMock(...args);
      },
    },
  });
  return {
    AvaSupabase: {
      db: () => {
        return dbClient;
      },
      getEdgeFunctionsURL: () => {
        return "http://localhost:54321/functions/v1";
      },
    },
  };
});

function _withStatuses(cases: readonly ReadCase[]) {
  return cases.flatMap((readCase) => {
    return ([401, 403] as const).map((status) => {
      return { ...readCase, status };
    });
  });
}

function _refuse(
  options: Readonly<{ resource: string; answer: HttpAnswer }>,
): void {
  fetchMock.mockImplementation(
    makeRefusingFetch({ ...options, rowsByTable: ROWS_BY_TABLE }),
  );
}

function _countRequests(resource: string): number {
  return fetchMock.mock.calls.filter(([request]) => {
    return getRequestedResource(request) === resource;
  }).length;
}

/** Runs one refused read and tells which access it left. */
async function _runRefusedRead(
  options: Readonly<{
    resource: string;
    answer: HttpAnswer;
    run: () => Promise<unknown>;
  }>,
) {
  const ticket = captureCatalogTestTicket();
  const siblingTicket = captureCatalogTestTicket(OTHER_DATASET_ID);
  _refuse(options);
  const outcome = await settleWithRetries(options.run());
  return {
    outcome,
    access: {
      dataset: LocationReadScope.isCurrent(ticket),
      sibling: LocationReadScope.isCurrent(siblingTicket),
      requests: _countRequests(options.resource),
    },
  };
}

beforeEach(() => {
  fetchMock.mockReset();
  installRefusedHttpReadsHarness();
  vi.stubGlobal("fetch", fetchMock);
  vi.spyOn(AvaSupabase.db().auth, "getSession").mockResolvedValue({
    data: {
      session: createPartialDoubleForTest<Session>({
        access_token: "test-token",
      }),
    },
    error: null,
  });
  vi.spyOn(LocalDatasetClient, "getById").mockResolvedValue(undefined);
});

afterEach(teardownRefusedHttpReadsHarness);

describe("a source read refused by the server", () => {
  it.each(_withStatuses(REPORTED_READS))(
    "ends access and fails once when $status answers $read",
    async ({ resource, run, status }) => {
      const { outcome, access } = await _runRefusedRead({
        resource,
        run,
        answer: { status, body: { message: "Refused" } },
      });

      expect(outcome).toMatchObject({ status });
      expect(access).toEqual({
        dataset: false,
        sibling: status === 403,
        requests: 1,
      });
    },
  );

  it.each(_withStatuses(OPTIONAL_READS))(
    "ends access when $status answers $read",
    async ({ resource, run, status }) => {
      const { access } = await _runRefusedRead({
        resource,
        run,
        answer: { status, body: { message: "Refused" } },
      });

      expect(access).toEqual({
        dataset: false,
        sibling: status === 403,
        requests: 1,
      });
    },
  );

  it.each([
    { answer: "an HTTP 403", status: 403, statusCode: "403" },
    { answer: "an HTTP 400 that names a 403", status: 400, statusCode: "403" },
  ])(
    "never loads this device's copy when storage answers $answer",
    async ({ status, statusCode }) => {
      const getLocalCopy = vi
        .spyOn(LocalDatasetClient, "getById")
        .mockResolvedValue(
          createPartialDoubleForTest<
            NonNullable<Awaited<ReturnType<typeof LocalDatasetClient.getById>>>
          >({ parseStatus: "ready", parquetData: new Blob(["local"]) }),
        );

      const { outcome, access } = await _runRefusedRead({
        resource: STORED_PARQUET,
        answer: {
          status,
          body: { statusCode, error: "Unauthorized", message: "Refused" },
        },
        run: async () => {
          return await createDatasetParquetWrapper().acquire?.(...ACQUIRE_ARGS);
        },
      });

      expect(outcome).toMatchObject({ status: 403 });
      expect(access).toMatchObject({ dataset: false, sibling: true });
      expect(getLocalCopy).not.toHaveBeenCalled();
    },
  );
});

describe("a source read that fails without a refusal", () => {
  it.each([401, 403])(
    "keeps access when Google itself answers %s",
    async (status) => {
      const { outcome, access } = await _runRefusedRead({
        resource: LIVE_SOURCE,
        answer: {
          status,
          body: { error: { code: "owner-reconnect-required" } },
        },
        run: () => {
          return GoogleSheetDatasetProxy.fetchCsv({
            datasetId: LOCATED_DATASET_ID,
          });
        },
      });

      expect(outcome).toMatchObject({ name: "GoogleDriveError" });
      expect(access).toMatchObject({ dataset: true, sibling: true });
    },
  );

  it("asks again when the refusal answers a request older than the access", async () => {
    const firstAnswer = createDeferred<Response>();
    fetchMock.mockImplementation(async (request) => {
      const resource = getRequestedResource(request);
      if (resource === "datasets__csv_file" && _countRequests(resource) === 1) {
        return await firstAnswer.promise;
      }
      return makeJsonResponse({
        status: 200,
        body: resource === "datasets" ? ROWS_BY_TABLE.datasets : [],
      });
    });
    const olderRead = catchRejection(getRelationSources([LOCATED_DATASET_ID]));
    await vi.waitFor(() => {
      expect(_countRequests("datasets__csv_file")).toBe(1);
    });
    LocationReadScope.revoke(LOCATED_DATASET_ID);
    const ticket = captureCatalogTestTicket();
    const newerRead = catchRejection(getRelationSources([LOCATED_DATASET_ID]));
    await vi.advanceTimersByTimeAsync(0);
    expect(_countRequests("datasets__csv_file")).toBe(1);
    firstAnswer.resolve(
      makeJsonResponse({ status: 403, body: { message: "Refused" } }),
    );

    await olderRead;

    expect(await newerRead).toBeInstanceOf(Array);
    expect(_countRequests("datasets__csv_file")).toBe(2);
    expect(LocationReadScope.isCurrent(ticket)).toBe(true);
  });
});
