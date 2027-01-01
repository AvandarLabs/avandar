/**
 * Integration tests exercising the real `QueryMediator` ->
 * `createRegistryForFetch` -> `PostgresTableWrapper` / `GoogleSheetsWrapper`
 * -> `readRelationCsv` path on cold settings failure with extra catalog
 * outputs, verifying explicit physical CSV typing, same lease, no browser
 * catalog fallback inside CSV reading, and inferred Sheets loading.
 */

import { Model } from "@avandar/models";
import { MIMEType } from "@avandar/utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  LOCATED_DATASET_ID,
  LOCATED_LATITUDE_COLUMN_ID,
  LOCATED_LONGITUDE_COLUMN_ID,
  LOCATED_MATCH_COLUMN_ID,
  LOCATED_PRINCIPAL_KEY,
  LOCATED_USER_ID,
  LOCATED_WORKSPACE_ID,
  makeLocatedColumnForTest,
} from "@/clients/qetl/QueryMediator/__tests__/datasetLocations.fixtures";
import { CatalogReads } from "@/clients/qetl/QueryMediator/CatalogReads/CatalogReads";
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { QueryableRelationColumns } from "@/clients/qetl/QueryMediator/QueryableRelationColumns/QueryableRelationColumns";
import { createInMemoryRelationCache } from "@/clients/qetl/RelationCache/__tests__/createInMemoryRelationCache";
import { AvaQueryClient } from "@/config/AvaQueryClient";
import type { DatabaseConnection } from "$/models/connections/DatabaseConnection/DatabaseConnection";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { GoogleSheetsDataset } from "$/models/datasets/GoogleSheetsDataset/GoogleSheetsDataset";
import type { PostgresTableDataset } from "$/models/datasets/PostgresTableDataset/PostgresTableDataset";
import type { UserProfile } from "$/models/User/UserProfile";
import type { InMemoryRelationCache } from "@/clients/qetl/RelationCache/__tests__/createInMemoryRelationCache";

const FIXTURE_TS = "2026-12-20T10:00:00.000Z";
const COL_PREFIX = "33333333-3333-4333-8333-33333333331";
const TRANSCODED_PARQUET = new Blob(["transcoded-parquet"], {
  type: MIMEType.APPLICATION_PARQUET,
});

const {
  datasetColumnGetAllMock,
  datasetGetAllMock,
  dropTableViewAndFileMock,
  foundLocationsGetAllByDatasetIdMock,
  getTableOrViewNamesMock,
  googleSheetsSourceGetAllMock,
  loadCsvMock,
  loadParquetMock,
  locationSettingsGetByDatasetIdMock,
  postgresSourceGetAllMock,
  projectParquetBlobMock,
  runRawQueryMock,
} = vi.hoisted(() => {
  return {
    datasetColumnGetAllMock: vi.fn(),
    datasetGetAllMock: vi.fn(),
    dropTableViewAndFileMock: vi.fn(),
    foundLocationsGetAllByDatasetIdMock: vi.fn(),
    getTableOrViewNamesMock: vi.fn(),
    googleSheetsSourceGetAllMock: vi.fn(),
    loadCsvMock: vi.fn(),
    loadParquetMock: vi.fn(),
    locationSettingsGetByDatasetIdMock: vi.fn(),
    postgresSourceGetAllMock: vi.fn(),
    projectParquetBlobMock: vi.fn(),
    runRawQueryMock: vi.fn(),
  };
});

function _cachedGetAll(getAll: unknown) {
  return {
    withCache: () => {
      return {
        withEnsureQueryData: () => {
          return { getAll };
        },
      };
    },
  };
}

vi.mock("@/clients/DuckDbClient/DuckDbClient", () => {
  return {
    DuckDbClient: {
      dropTableViewAndFile: dropTableViewAndFileMock,
      getTableOrViewNames: getTableOrViewNamesMock,
      loadCsv: loadCsvMock,
      loadParquet: loadParquetMock,
      projectParquetBlob: projectParquetBlobMock,
      runRawQuery: runRawQueryMock,
    },
  };
});
vi.mock("$/db/supabase/AvaSupabase", () => {
  const session = { data: { session: { access_token: "test-access-token" } } };
  return {
    AvaSupabase: {
      db: () => {
        return {
          auth: {
            getSession: vi.fn(async () => {
              return session;
            }),
          },
        };
      },
      getEdgeFunctionsURL: () => {
        return "https://project.supabase.co/functions/v1";
      },
    },
  };
});
vi.mock("@/clients/datasets/DatasetClient/DatasetClient", () => {
  return { DatasetClient: _cachedGetAll(datasetGetAllMock) };
});
vi.mock("@/clients/datasets/source-datasets/PostgresTableDatasetClient", () => {
  return {
    PostgresTableDatasetClient: _cachedGetAll(postgresSourceGetAllMock),
  };
});
vi.mock("@/clients/datasets/source-datasets/GoogleSheetsDatasetClient", () => {
  return {
    GoogleSheetsDatasetClient: _cachedGetAll(googleSheetsSourceGetAllMock),
  };
});
vi.mock("@/clients/datasets/DatasetColumnClient", async () => {
  const { buildCachedClientMock } =
    await import("@/clients/qetl/QueryMediator/__tests__/buildCachedClientMock");
  return {
    DatasetColumnClient: buildCachedClientMock({
      clientName: "DatasetColumnClient",
      methods: { getAll: datasetColumnGetAllMock },
    }),
  };
});
vi.mock("@/clients/dataDictionaries/DictionaryBindingClient", async () => {
  return (
    await import("@/lib/dataDictionaries/loadColumnReplacements/__tests__/noDictionaryBindingsClient")
  ).NO_DICTIONARY_BINDINGS_CLIENT_MODULE;
});
vi.mock(
  "@/clients/datasets/DatasetGeocodingBindingClient/DatasetGeocodingBindingClient",
  async () => {
    const { buildCachedClientMock } =
      await import("@/clients/qetl/QueryMediator/__tests__/buildCachedClientMock");
    return {
      DatasetGeocodingBindingClient: buildCachedClientMock({
        clientName: "DatasetGeocodingBindingClient",
        methods: { getByDatasetId: locationSettingsGetByDatasetIdMock },
      }),
    };
  },
);
vi.mock(
  "@/clients/datasets/GeocodedAddressClient/GeocodedAddressClient",
  async () => {
    const { buildCachedClientMock } =
      await import("@/clients/qetl/QueryMediator/__tests__/buildCachedClientMock");
    return {
      GeocodedAddressClient: buildCachedClientMock({
        clientName: "GeocodedAddressClient",
        methods: { getAllByDatasetId: foundLocationsGetAllByDatasetIdMock },
      }),
    };
  },
);
vi.mock(
  "@/clients/qetl/QueryMediator/relationLoading/getVirtualRelationDefinitions/getVirtualRelationDefinitions",
  async (importOriginal) => {
    return {
      ...(await importOriginal<
        typeof import("@/clients/qetl/QueryMediator/relationLoading/getVirtualRelationDefinitions/getVirtualRelationDefinitions")
      >()),
      getVirtualRelationDefinitions: async () => {
        return {};
      },
    };
  },
);

const POSTGRES_CATALOG_COLUMNS: readonly DatasetColumn.T[] = (
  [
    [`${COL_PREFIX}1`, "id", "id", "bigint", 0],
    [`${COL_PREFIX}2`, "zip_code", "zip_code", "varchar", 1],
    [`${COL_PREFIX}3`, "latitude", "latitude", "varchar", 2],
    [LOCATED_LATITUDE_COLUMN_ID, "latitude_2", "lat_renamed", "double", 3],
    [LOCATED_LONGITUDE_COLUMN_ID, "longitude", "lng_renamed", "double", 4],
    [LOCATED_MATCH_COLUMN_ID, "location_match", "match_renamed", "varchar", 5],
  ] as const
).map(([id, originalName, name, dataType, columnIdx]) => {
  return makeLocatedColumnForTest({
    id: id as DatasetColumn.Id,
    originalName,
    name,
    dataType,
    columnIdx,
  });
});

const BASE_SCOPE = {
  datasetId: LOCATED_DATASET_ID,
  workspaceId: LOCATED_WORKSPACE_ID,
  createdAt: FIXTURE_TS,
  updatedAt: FIXTURE_TS,
} as const;

function _makeDataset(
  sourceType: "postgres_table" | "google_sheets",
): Dataset.T {
  return Model.make("Dataset", {
    id: LOCATED_DATASET_ID,
    name: `dataset-${sourceType}`,
    description: undefined,
    sourceType,
    isRestricted: false,
    ownerId: LOCATED_USER_ID,
    ownerProfileId: "00000000-0000-4000-8000-000000000002" as UserProfile.Id,
    workspaceId: LOCATED_WORKSPACE_ID,
    dateOfLastSync: FIXTURE_TS,
    createdAt: FIXTURE_TS,
    updatedAt: FIXTURE_TS,
  });
}

const POSTGRES_SOURCE: PostgresTableDataset.T = Model.make(
  "PostgresTableDataset",
  {
    ...BASE_SCOPE,
    id: "66666666-6666-4666-8666-666666666602" as PostgresTableDataset.Id,
    connectionId:
      "66666666-6666-4666-8666-666666666601" as DatabaseConnection.Id,
    schemaName: "public",
    tableName: "locations",
    relationKind: "table",
  },
);
const SHEETS_SOURCE: GoogleSheetsDataset.T = Model.make("GoogleSheetsDataset", {
  ...BASE_SCOPE,
  id: "66666666-6666-4666-8666-666666666603" as GoogleSheetsDataset.Id,
  googleDocumentId: "doc-1",
  googleAccountId: "acct-1",
  rowsToSkip: 0,
  sheetName: "Sheet1",
});

async function _createMediator(cache: InMemoryRelationCache) {
  const { QueryMediatorFactory } =
    await import("@/clients/qetl/QueryMediator/QueryMediator");
  const getDatasetIds = async () => {
    return [LOCATED_DATASET_ID];
  };
  return QueryMediatorFactory.create("QueryMediator", {
    state: {
      workspaceAuthorization: {
        userId: LOCATED_USER_ID,
        workspaceId: LOCATED_WORKSPACE_ID,
        sessionGeneration: LocationReadScope.getSessionGeneration(),
        workspaceEpoch:
          LocationReadScope.getWorkspaceEpoch(LOCATED_WORKSPACE_ID),
      },
      getQueryDependencies: getDatasetIds,
      getDuckDbLeaseDatasetIds: getDatasetIds,
      relationCache: cache,
      principalKey: LOCATED_PRINCIPAL_KEY,
    },
  });
}

function _stubCsvFetch(
  options: Readonly<{
    csvText: string;
    headers: Readonly<Record<string, string>>;
  }>,
): void {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => {
      return new Response(options.csvText, {
        status: 200,
        headers: options.headers,
      });
    }),
  );
}

function _firstMockArg(
  mockFn: ReturnType<typeof vi.fn>,
): Record<string, unknown> {
  return mockFn.mock.calls[0]?.[0] as Record<string, unknown>;
}

let relationCache: InMemoryRelationCache;

beforeEach(() => {
  vi.clearAllMocks();
  AvaQueryClient.clear();
  QueryableRelationColumns.clear();
  LocationReadScope.resetForTest();
  CatalogReads.resetForTest();
  dropTableViewAndFileMock.mockResolvedValue(undefined);
  LocationReadScope.setDependenciesForTest({
    duckDbClient: { dropTableViewAndFile: dropTableViewAndFileMock },
  });
  LocationReadScope.onAuthChange("SIGNED_IN", LOCATED_USER_ID);
  relationCache = createInMemoryRelationCache();
  getTableOrViewNamesMock.mockResolvedValue([]);
  postgresSourceGetAllMock.mockResolvedValue([]);
  googleSheetsSourceGetAllMock.mockResolvedValue([]);
  datasetColumnGetAllMock.mockResolvedValue([...POSTGRES_CATALOG_COLUMNS]);
  foundLocationsGetAllByDatasetIdMock.mockResolvedValue([]);
  loadCsvMock.mockResolvedValue({ parquetData: TRANSCODED_PARQUET });
  loadParquetMock.mockResolvedValue({});
  projectParquetBlobMock.mockImplementation(
    async ({ parquetBlob }: { parquetBlob: Blob }) => {
      return parquetBlob;
    },
  );
  runRawQueryMock.mockResolvedValue({
    data: [{ id: 1, zip_code: "02134", latitude: "real" }],
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  LocationReadScope.resetForTest();
  CatalogReads.resetForTest();
});

describe("QueryMediator Postgres CSV header trust vs Sheets inference", () => {
  it("types Postgres CSV from its physical header under the same lease when cold settings fail and catalog lists generated outputs", async () => {
    datasetGetAllMock.mockResolvedValue([_makeDataset("postgres_table")]);
    postgresSourceGetAllMock.mockResolvedValue([POSTGRES_SOURCE]);
    locationSettingsGetByDatasetIdMock.mockRejectedValue(
      new Error("cold settings outage"),
    );
    const edgeCsv = "id,zip_code,latitude\r\n1,02134,real\r\n";
    _stubCsvFetch({
      csvText: edgeCsv,
      headers: { "Content-Type": "text/csv" },
    });
    const mediator = await _createMediator(relationCache);
    const rawSql = [
      'SELECT "id", "zip_code", "latitude"',
      `FROM "${LOCATED_DATASET_ID}"`,
    ].join(" ");

    const result = await mediator.runQuery({ rawSql });

    expect(result).toEqual({
      data: [{ id: 1, zip_code: "02134", latitude: "real" }],
    });
    expect(loadCsvMock).toHaveBeenCalledTimes(1);
    const loadCsv = _firstMockArg(loadCsvMock);
    const loadParquet = _firstMockArg(loadParquetMock);
    expect(loadCsv).toMatchObject({
      tableName: LOCATED_DATASET_ID,
      fileText: edgeCsv,
      columns: [
        ["id", "VARCHAR"],
        ["zip_code", "VARCHAR"],
        ["latitude", "VARCHAR"],
      ],
    });
    expect(loadCsv.datasetDuckDbLease).toBe(loadParquet.datasetDuckDbLease);
    expect(Object.keys(loadParquet)).not.toContain("locationJoin");
    expect(datasetColumnGetAllMock).toHaveBeenCalledTimes(1);
    expect(datasetColumnGetAllMock).toHaveBeenCalledWith({
      where: { dataset_id: { in: [LOCATED_DATASET_ID] } },
    });
    expect(foundLocationsGetAllByDatasetIdMock).not.toHaveBeenCalled();
  });

  it("keeps Google Sheets CSV loading inferred without passing explicit columns", async () => {
    datasetGetAllMock.mockResolvedValue([_makeDataset("google_sheets")]);
    googleSheetsSourceGetAllMock.mockResolvedValue([SHEETS_SOURCE]);
    locationSettingsGetByDatasetIdMock.mockResolvedValue(undefined);
    const sheetCsv = "city,population\r\nNairobi,4400000\r\n";
    _stubCsvFetch({
      csvText: sheetCsv,
      headers: { "Content-Type": "text/csv", "X-Ava-Source-Version": "v1" },
    });
    const mediator = await _createMediator(relationCache);

    await mediator.runQuery({
      rawSql: `SELECT "city" FROM "${LOCATED_DATASET_ID}"`,
    });

    expect(loadCsvMock).toHaveBeenCalledTimes(1);
    const loadCsv = _firstMockArg(loadCsvMock);
    const loadParquet = _firstMockArg(loadParquetMock);
    expect(loadCsv.fileText).toBe(sheetCsv);
    expect(loadCsv.datasetDuckDbLease).toBe(loadParquet.datasetDuckDbLease);
    expect(Object.keys(loadCsv)).not.toContain("columns");
    expect(datasetColumnGetAllMock).toHaveBeenCalledTimes(1);
  });
});
