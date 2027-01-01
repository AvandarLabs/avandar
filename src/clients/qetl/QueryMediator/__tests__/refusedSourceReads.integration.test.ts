/**
 * Integration tests for which access ends when the server refuses a read that
 * loads, converts, or publishes one dataset. Every request is sent by a real
 * Supabase client. Only the network and the session are stubbed.
 */

import { createClient } from "@supabase/supabase-js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AvaSupabase } from "$/db/supabase/AvaSupabase";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { preparePublishSnapshot } from "@/clients/dashboards/DashboardClient/dashboardSnapshotHelpers/dashboardPublishSnapshots/dashboardPublishSnapshots";
import { getSnapshotReplacementMetadata } from "@/clients/dashboards/DashboardClient/dashboardSnapshotHelpers/snapshotReplacementMetadata";
import { LocalDatasetClient } from "@/clients/datasets/LocalDatasetClient/LocalDatasetClient";
import { GoogleSheetDatasetProxy } from "@/clients/google/GoogleSheetDatasetProxy/GoogleSheetDatasetProxy";
import {
  LOCATED_DATASET_ID,
  LOCATED_WORKSPACE_ID,
} from "@/clients/qetl/QueryMediator/__tests__/datasetLocations.fixtures";
import {
  getRequestedResource,
  installRefusedHttpReadsHarness,
  LIVE_SOURCE,
  makeDatasetRow,
  makeJsonResponse,
  makeRefusingFetch,
  ROW_TIMESTAMP,
  settleWithRetries,
  STORED_PARQUET,
  teardownRefusedHttpReadsHarness,
} from "@/clients/qetl/QueryMediator/__tests__/refusedHttpReads.fixtures";
import {
  captureCatalogTestTicket,
  catchRejection,
  createDeferred,
  makeCatalogTestDataset,
} from "@/clients/qetl/QueryMediator/CatalogReads/__tests__/catalogReadsTestHarness";
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { OTHER_DATASET_ID } from "@/clients/qetl/QueryMediator/datasetLocations/collectAddressChains/__tests__/collectAddressChains.fixtures";
import { NO_DATASET_LOCATIONS } from "@/clients/qetl/QueryMediator/datasetLocations/loadDatasetLocations/loadDatasetLocations";
import { getRelationSources } from "@/clients/qetl/QueryMediator/getRelationSources";
import { getVirtualRelationDefinitions } from "@/clients/qetl/QueryMediator/relationLoading/getVirtualRelationDefinitions/getVirtualRelationDefinitions";
import { getWrapperForRef } from "@/clients/qetl/RelationRegistry/RelationRegistry";
import { createDefaultRegistry } from "@/clients/qetl/wrappers/createDefaultRegistry";
import { createDatasetParquetWrapper } from "@/clients/qetl/wrappers/DatasetParquetWrapper/DatasetParquetWrapper";
import { readDatasetRelationSchema } from "@/clients/qetl/wrappers/DatasetParquetWrapper/readDatasetRelationSchema";
import { createPostgresTableWrapper } from "@/clients/qetl/wrappers/PostgresTableWrapper/PostgresTableWrapper";
import { createVirtualDatasetWrapper } from "@/clients/qetl/wrappers/VirtualDatasetWrapper/VirtualDatasetWrapper";
import { loadColumnReplacements } from "@/lib/dataDictionaries/loadColumnReplacements/loadColumnReplacements";
import { fetchOpenDataParquetCopy } from "@/lib/openData/fetchOpenDataParquetCopy/fetchOpenDataParquetCopy";
import type { Dashboard } from "$/models/Dashboard/Dashboard";
import type { HttpAnswer } from "@/clients/qetl/QueryMediator/__tests__/refusedHttpReads.fixtures";
import type { ILogger } from "@avandar/logger";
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

type ReadCase = Readonly<{
  read: string;
  resource: string;
  run: () => Promise<unknown>;
}>;

const COLUMN_ID = "33333333-3333-4333-8333-333333333341";
const SOURCE_REF = { kind: "dataset", id: LOCATED_DATASET_ID } as const;
const ACQUIRE_OPTIONS = {
  ref: SOURCE_REF,
  context: {
    workspaceId: LOCATED_WORKSPACE_ID,
    logger: createPartialDoubleForTest<ILogger>(console),
  },
} as const;

/** A listing read through its source's API, so its rows are a built copy. */
const CATALOG_LISTING_ROW = {
  id: "55555555-5555-4555-8555-555555555552",
  created_at: ROW_TIMESTAMP,
  updated_at: ROW_TIMESTAMP,
  date_of_last_sync: null,
  date_of_last_update: null,
  coverage_start_date: null,
  coverage_end_date: null,
  parquet_file_name: null,
  display_name: "Open data listing",
  pipeline_name: null,
  pipeline_run_id: null,
  organization1_name: "City",
  external_service_name: null,
  external_dataset_id: null,
  source_url: null,
  canonical_urls: null,
  license: null,
  update_frequency: null,
  description: null,
  notes: null,
  metadata: null,
  access_kind: "api_resource",
  api_service: "socrata",
  api_base_url: null,
  api_resource_id: null,
  api_resource_format: null,
  pipeline_scope_keys: [],
  date_column_type_last_verified: null,
  is_invalid: false,
  invalid_dataset_reason: null,
  is_workspace_loadable: true,
  source_asset_type: null,
  source_download_url: null,
  organization2_name: null,
  organization3_name: null,
  organization4_name: null,
  domains: null,
  tags: null,
  additional_source_metadata: null,
  drive_id: null,
  parquet_cache_status: null,
  parquet_cache_build_id: null,
  parquet_cache_build_started_at: null,
  parquet_cache_failure_code: null,
  parquet_cache_folder_path: null,
  parquet_cache_part_count: null,
  parquet_cache_source_version: null,
  parquet_cache_built_at: null,
  parquet_cache_row_count: null,
  parquet_cache_byte_size: null,
  parquet_cache_checked_at: null,
  parquet_cache_checked_source_version: null,
  companion_listings: [],
  api_freshness_probe: null,
  search_vector: null,
} as const;

const ROWS_BY_TABLE = {
  datasets: [makeDatasetRow()],
  datasets__open_data: [
    {
      id: "55555555-5555-4555-8555-555555555551",
      dataset_id: LOCATED_DATASET_ID,
      workspace_id: LOCATED_WORKSPACE_ID,
      catalog_listing_id: CATALOG_LISTING_ROW.id,
      created_at: ROW_TIMESTAMP,
      updated_at: ROW_TIMESTAMP,
    },
  ],
  data_catalog_listings: [CATALOG_LISTING_ROW],
  dataset_columns__dictionary_bindings: [
    {
      id: "44444444-4444-4444-8444-444444444441",
      dataset_id: LOCATED_DATASET_ID,
      dataset_column_id: COLUMN_ID,
      workspace_id: LOCATED_WORKSPACE_ID,
      dictionary_id: "44444444-4444-4444-8444-444444444442",
      code_list_id: "44444444-4444-4444-8444-444444444443",
      entry_id: null,
      applied_dictionary_version: 1,
      direction: "decode",
      keeps_original: false,
      mode: "convert",
      pinned_is_ordered: null,
      pinned_pairs: null,
      replaced_data_type: null,
      value_overrides: [],
      created_at: ROW_TIMESTAMP,
      updated_at: ROW_TIMESTAMP,
    },
  ],
} as const;

const DASHBOARD = createPartialDoubleForTest<Dashboard.T>({
  workspaceId: LOCATED_WORKSPACE_ID,
  config: createPartialDoubleForTest<Dashboard.T["config"]>({
    root: {},
    content: [
      {
        type: "DataViz",
        props: {
          id: "tile",
          nlQuery: { rawSql: `SELECT * FROM "${LOCATED_DATASET_ID}"` },
        },
      },
    ],
  }),
});

function _rejectUnreachedRead(): Promise<never> {
  throw new Error("The refused read should have stopped this one");
}

function _loadReplacements(): Promise<unknown> {
  return loadColumnReplacements([LOCATED_DATASET_ID], {
    columns: [],
    locations: NO_DATASET_LOCATIONS,
  });
}

function _preparePublish(): Promise<unknown> {
  return preparePublishSnapshot({
    dashboard: DASHBOARD,
    settings: { version: 1, slices: {} },
    maps: [],
  });
}

/** Reads whose failure a query or publish reports. */
const REPORTED_READS: readonly ReadCase[] = [
  {
    read: "the dataset rows a query loads",
    resource: "datasets",
    run: () => {
      return getRelationSources([LOCATED_DATASET_ID]);
    },
  },
  {
    read: "the source record of a dataset a query loads",
    resource: "datasets__csv_file",
    run: () => {
      return getRelationSources([LOCATED_DATASET_ID]);
    },
  },
  {
    read: "the dataset row a relation is described from",
    resource: "datasets",
    run: async () => {
      const registry = createDefaultRegistry({});
      return await getWrapperForRef(registry, SOURCE_REF)?.describe(SOURCE_REF);
    },
  },
  {
    read: "the columns a relation is described from",
    resource: "dataset_columns",
    run: () => {
      return readDatasetRelationSchema(LOCATED_DATASET_ID);
    },
  },
  {
    read: "a stored file",
    resource: STORED_PARQUET,
    run: async () => {
      return await createDatasetParquetWrapper().acquire?.(ACQUIRE_OPTIONS);
    },
  },
  {
    read: "the request for an open data copy",
    resource: LIVE_SOURCE,
    run: async () => {
      return await createDatasetParquetWrapper({
        getDataset: async () => {
          return { ...makeCatalogTestDataset(), sourceType: "open_data" };
        },
        fetchApiOpenDataParquetCopy: fetchOpenDataParquetCopy,
      }).acquire?.(ACQUIRE_OPTIONS);
    },
  },
  {
    read: "the SQL of a virtual dataset",
    resource: "datasets__virtual",
    run: async () => {
      return await createVirtualDatasetWrapper({
        runParquetQuery: _rejectUnreachedRead,
      }).acquire?.(ACQUIRE_OPTIONS);
    },
  },
  {
    read: "the rows of a Postgres table",
    resource: LIVE_SOURCE,
    run: async () => {
      return await createPostgresTableWrapper({
        readCsv: _rejectUnreachedRead,
      }).acquire?.(ACQUIRE_OPTIONS);
    },
  },
  {
    read: "the rows of a Google Sheet",
    resource: LIVE_SOURCE,
    run: () => {
      return GoogleSheetDatasetProxy.fetchCsv({
        datasetId: LOCATED_DATASET_ID,
      });
    },
  },
  {
    read: "the version of a Google Sheet",
    resource: LIVE_SOURCE,
    run: () => {
      return GoogleSheetDatasetProxy.fetchVersion({
        datasetId: LOCATED_DATASET_ID,
      });
    },
  },
  {
    read: "the dataset rows a publish copies",
    resource: "datasets",
    run: _preparePublish,
  },
  {
    read: "the columns a publish copies",
    resource: "dataset_columns",
    run: _preparePublish,
  },
  {
    read: "the converted columns a publish copies",
    resource: "dataset_columns__dictionary_bindings",
    run: () => {
      return getSnapshotReplacementMetadata({
        columns: [],
        datasetIds: [LOCATED_DATASET_ID],
        workspaceId: LOCATED_WORKSPACE_ID,
      });
    },
  },
];

/** Reads a query can do without, so their failure is only logged. */
const OPTIONAL_READS: readonly ReadCase[] = [
  {
    read: "the definitions of virtual datasets",
    resource: "datasets__virtual",
    run: () => {
      return getVirtualRelationDefinitions([LOCATED_DATASET_ID]);
    },
  },
  {
    read: "the columns to convert",
    resource: "dataset_columns__dictionary_bindings",
    run: _loadReplacements,
  },
  {
    read: "the code lists to convert with",
    resource: "data_dictionaries__code_lists",
    run: _loadReplacements,
  },
];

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
          return await createDatasetParquetWrapper().acquire?.(ACQUIRE_OPTIONS);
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
