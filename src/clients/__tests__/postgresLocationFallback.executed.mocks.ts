/**
 * Shared hoisted mocks, catalog fixtures, and mediator helpers for the
 * executed Postgres CSV location fallback integration suite. Leaves
 * `createRegistryForFetch`, `createDefaultRegistry`, `PostgresTableWrapper`,
 * `acquirePostgresTableRelation`, and `readRelationCsv` unmocked.
 */

import { Model } from "@avandar/models";
import { QueryClient } from "@tanstack/react-query";
import { vi } from "vitest";
import { createPostgresNodeDuckDbHarness } from "@/clients/__tests__/postgresLocationFallback.executed.fixtures";
import { resetTrackedLocationLookupsForTest } from "@/clients/DuckDbClient/locationLookupLifecycle/locationLookupLifecycle";
import {
  LOCATED_DATASET_ID,
  LOCATED_LATITUDE_COLUMN_ID,
  LOCATED_LONGITUDE_COLUMN_ID,
  LOCATED_MATCH_COLUMN_ID,
  LOCATED_PRINCIPAL_KEY,
  LOCATED_USER_ID,
  LOCATED_WORKSPACE_ID,
  makeFoundLocationForTest,
  makeLocatedColumnForTest,
  makeLocationSettingsForTest,
} from "@/clients/qetl/QueryMediator/__tests__/datasetLocations.fixtures";
import { CatalogReads } from "@/clients/qetl/QueryMediator/CatalogReads/CatalogReads";
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { QueryableRelationColumns } from "@/clients/qetl/QueryMediator/QueryableRelationColumns/QueryableRelationColumns";
import { createInMemoryRelationCache } from "@/clients/qetl/RelationCache/__tests__/createInMemoryRelationCache";
import { AvaQueryClient } from "@/config/AvaQueryClient";
import { withDuckDb } from "../../../tests/integration/queries/executedDuckDb";
import type { DatabaseConnection } from "$/models/connections/DatabaseConnection/DatabaseConnection";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { DatasetGeocodingBinding } from "$/models/datasets/DatasetGeocodingBinding/DatasetGeocodingBinding";
import type { GeocodedAddress } from "$/models/datasets/GeocodedAddress/GeocodedAddress";
import type { PostgresTableDataset } from "$/models/datasets/PostgresTableDataset/PostgresTableDataset";
import type { UserProfile } from "$/models/User/UserProfile";
import type { PostgresNodeDuckDbHarness } from "@/clients/__tests__/postgresLocationFallback.executed.fixtures";
import type {
  DuckDbLoadParquetOptions,
  RawQueryOptions,
} from "@/clients/DuckDbClient/duckDbClientOperations";
import type { DuckDbLoadCsvOptions } from "@/clients/DuckDbClient/duckDbCsvLoad";
import type { IQueryMediator } from "@/clients/qetl/QueryMediator/QueryMediator";
import type { InMemoryRelationCache } from "@/clients/qetl/RelationCache/__tests__/createInMemoryRelationCache";

const FIXTURE_TS = "2026-12-20T10:00:00.000Z";
const PG_COL_PREFIX = "33333333-3333-4333-8333-33333333332";
const PG_ZIP_COLUMN_ID = `${PG_COL_PREFIX}2` as DatasetColumn.Id;

/** Stored location binding for `zip_code` and the three renamed outputs. */
export const PG_LOCATION_BINDING: DatasetGeocodingBinding.T =
  makeLocationSettingsForTest({
    addressColumnIds: [PG_ZIP_COLUMN_ID],
    latitudeColumnId: LOCATED_LATITUDE_COLUMN_ID,
    longitudeColumnId: LOCATED_LONGITUDE_COLUMN_ID,
    matchColumnId: LOCATED_MATCH_COLUMN_ID,
  });

/** Found location row matching `zip_code = "02134"`. */
export const PG_FOUND_LOCATION: GeocodedAddress.T = makeFoundLocationForTest({
  addressKey: "02134",
  addressText: "02134",
  latitude: 42.3539,
  longitude: -71.1337,
  precision: "postal_code",
  source: "provider",
});

/** Three physical columns plus three renamed/retyped generated outputs. */
export const PG_BOUND_CATALOG_COLUMNS: readonly DatasetColumn.T[] = (
  [
    [`${PG_COL_PREFIX}1`, "id", "id", "bigint", 0],
    [PG_ZIP_COLUMN_ID, "zip_code", "zip_code", "varchar", 1],
    [`${PG_COL_PREFIX}3`, "latitude", "latitude", "varchar", 2],
    [LOCATED_LATITUDE_COLUMN_ID, "latitude_2", "lat_renamed", "double", 3],
    [LOCATED_LONGITUDE_COLUMN_ID, "longitude", "lng_renamed", "double", 4],
    [LOCATED_MATCH_COLUMN_ID, "location_match", "match_renamed", "varchar", 5],
  ] as const
).map(([id, originalName, name, dataType, columnIdx]) => {
  return makeLocatedColumnForTest({
    id: id as DatasetColumn.Id,
    originalName,
    name,
    detectedDataType: "VARCHAR",
    dataType,
    columnIdx,
  });
});

const POSTGRES_DATASET_RECORD: Dataset.T = Model.make("Dataset", {
  id: LOCATED_DATASET_ID,
  name: "pg-locations",
  description: undefined,
  sourceType: "postgres_table",
  isRestricted: false,
  ownerId: LOCATED_USER_ID,
  ownerProfileId: "00000000-0000-4000-8000-000000000002" as UserProfile.Id,
  workspaceId: LOCATED_WORKSPACE_ID,
  dateOfLastSync: FIXTURE_TS,
  createdAt: FIXTURE_TS,
  updatedAt: FIXTURE_TS,
});

const POSTGRES_SOURCE_RECORD: PostgresTableDataset.T = Model.make(
  "PostgresTableDataset",
  {
    id: "77777777-7777-4777-8777-777777777702" as PostgresTableDataset.Id,
    datasetId: LOCATED_DATASET_ID,
    workspaceId: LOCATED_WORKSPACE_ID,
    connectionId:
      "77777777-7777-4777-8777-777777777701" as DatabaseConnection.Id,
    schemaName: "public",
    tableName: "locations",
    relationKind: "table",
    createdAt: FIXTURE_TS,
    updatedAt: FIXTURE_TS,
  },
);

/** Hoisted mocks and harness handle for executed Postgres fallback tests. */
const {
  datasetColumnGetAllMock,
  datasetGetAllMock,
  foundLocationsGetAllByDatasetIdMock,
  harnessRef,
  loadCsvSpy,
  locationSettingsGetByDatasetIdMock,
  postgresSourceGetAllMock,
} = vi.hoisted(() => {
  return {
    datasetColumnGetAllMock: vi.fn(),
    datasetGetAllMock: vi.fn(),
    foundLocationsGetAllByDatasetIdMock: vi.fn(),
    harnessRef: {
      current: undefined as PostgresNodeDuckDbHarness | undefined,
    },
    loadCsvSpy: vi.fn(),
    locationSettingsGetByDatasetIdMock: vi.fn(),
    postgresSourceGetAllMock: vi.fn(),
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

type DropTableArg = Parameters<
  PostgresNodeDuckDbHarness["dropTableViewAndFile"]
>[0];

vi.mock("@/clients/DuckDbClient/DuckDbClient", () => {
  return {
    DuckDbClient: {
      dropTableViewAndFile: (options: DropTableArg) => {
        return harnessRef.current!.dropTableViewAndFile(options);
      },
      getTableOrViewNames: () => {
        return harnessRef.current!.getTableOrViewNames();
      },
      loadCsv: (options: Readonly<DuckDbLoadCsvOptions>) => {
        loadCsvSpy(options);
        return harnessRef.current!.loadCsv(options);
      },
      loadParquet: (options: Readonly<DuckDbLoadParquetOptions>) => {
        return harnessRef.current!.loadParquet(options);
      },
      projectParquetBlob: (options: {
        columns: readonly string[];
        parquetBlob: Blob;
      }) => {
        return harnessRef.current!.projectParquetBlob(options);
      },
      runRawQuery: (sql: string, options?: RawQueryOptions) => {
        return harnessRef.current!.runRawQuery(sql, options);
      },
    },
  };
});
vi.mock("$/db/supabase/AvaSupabase", () => {
  return {
    AvaSupabase: {
      db: () => {
        return {
          auth: {
            getSession: vi.fn(async () => {
              return {
                data: { session: { access_token: "test-access-token" } },
              };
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
vi.mock("@/clients/datasets/LocalDatasetClient/LocalDatasetClient", () => {
  return { LocalDatasetClient: { getById: vi.fn() } };
});
vi.mock(
  "@/clients/storage/DatasetParquetStorageClient/DatasetParquetStorageClient",
  () => {
    return { DatasetParquetStorageClient: {} };
  },
);
vi.mock("@/clients/datasets/DatasetClient/DatasetClient", () => {
  return { DatasetClient: _cachedGetAll(datasetGetAllMock) };
});
vi.mock("@/clients/datasets/source-datasets/PostgresTableDatasetClient", () => {
  return {
    PostgresTableDatasetClient: _cachedGetAll(postgresSourceGetAllMock),
  };
});
vi.mock("@/clients/dataDictionaries/DictionaryBindingClient", async () => {
  return (
    await import("@/lib/dataDictionaries/loadColumnReplacements/__tests__/noDictionaryBindingsClient")
  ).NO_DICTIONARY_BINDINGS_CLIENT_MODULE;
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
    const original =
      await importOriginal<
        typeof import("@/clients/qetl/QueryMediator/relationLoading/getVirtualRelationDefinitions/getVirtualRelationDefinitions")
      >();
    return {
      ...original,
      getVirtualRelationDefinitions: async () => {
        return {};
      },
    };
  },
);

/** Creates a verified workspace mediator backed by `relationCache`. */
export async function createExecutedPostgresMediator(
  relationCache: InMemoryRelationCache,
): Promise<IQueryMediator> {
  const { QueryMediatorFactory } =
    await import("@/clients/qetl/QueryMediator/QueryMediator");
  return QueryMediatorFactory.create("QueryMediator", {
    state: {
      workspaceAuthorization: {
        userId: LOCATED_USER_ID,
        workspaceId: LOCATED_WORKSPACE_ID,
        sessionGeneration: LocationReadScope.getSessionGeneration(),
        workspaceEpoch: LocationReadScope.getWorkspaceEpoch(
          LOCATED_WORKSPACE_ID,
        ),
      },
      getQueryDependencies: async () => {
        return [LOCATED_DATASET_ID];
      },
      getDuckDbLeaseDatasetIds: async () => {
        return [LOCATED_DATASET_ID];
      },
      relationCache,
      principalKey: LOCATED_PRINCIPAL_KEY,
    },
  });
}

/** Stubs global `fetch` to return an authenticated Postgres edge response. */
export function stubAuthenticatedPostgresEdgeCsv(csvText: string): {
  requests: ReadonlyArray<
    Readonly<{ url: string; authorization: string | undefined }>
  >;
} {
  const requests: Array<
    Readonly<{ url: string; authorization: string | undefined }>
  > = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
      const url = input instanceof Request ? input.url : input.toString();
      const authorization = new Headers(init?.headers).get("Authorization");
      requests.push({ url, authorization: authorization ?? undefined });
      return new Response(csvText, {
        status: 200,
        headers: { "Content-Type": "text/csv" },
      });
    }),
  );
  return { requests };
}

/** Resets mocks, caches, location scope, and default Postgres fixtures. */
export function resetExecutedPostgresFallbackState(): void {
  vi.clearAllMocks();
  AvaQueryClient.clear();
  QueryableRelationColumns.clear();
  resetTrackedLocationLookupsForTest();
  LocationReadScope.resetForTest();
  CatalogReads.resetForTest();
  const locationQueryClient = new QueryClient({
    defaultOptions: { queries: { staleTime: 6 * 60 * 1000, retry: false } },
  });
  LocationReadScope.setDependenciesForTest({
    queryClient: locationQueryClient,
    duckDbClient: {
      dropTableViewAndFile: (options) => {
        return harnessRef.current!.dropTableViewAndFile(options);
      },
    },
  });
  CatalogReads.setDependenciesForTest({
    queryClient: locationQueryClient,
    isOnline: () => {
      return true;
    },
  });
  LocationReadScope.onAuthChange("SIGNED_IN", LOCATED_USER_ID);
  datasetGetAllMock.mockResolvedValue([POSTGRES_DATASET_RECORD]);
  postgresSourceGetAllMock.mockResolvedValue([POSTGRES_SOURCE_RECORD]);
  datasetColumnGetAllMock.mockResolvedValue([...PG_BOUND_CATALOG_COLUMNS]);
  locationSettingsGetByDatasetIdMock.mockResolvedValue(PG_LOCATION_BINDING);
  foundLocationsGetAllByDatasetIdMock.mockResolvedValue([PG_FOUND_LOCATION]);
}

/** Runs `run` against a fresh in-memory Node DuckDB harness and cleans up. */
export async function runWithExecutedPostgresDuckDb(
  run: (options: {
    harness: PostgresNodeDuckDbHarness;
    relationCache: InMemoryRelationCache;
  }) => Promise<void>,
): Promise<void> {
  await withDuckDb(async (connection) => {
    const harness = await createPostgresNodeDuckDbHarness(connection);
    harnessRef.current = harness;
    const relationCache = createInMemoryRelationCache();
    try {
      await run({ harness, relationCache });
    } finally {
      harnessRef.current = undefined;
      harness.cleanup();
    }
  });
}

export {
  datasetColumnGetAllMock,
  foundLocationsGetAllByDatasetIdMock,
  loadCsvSpy,
  locationSettingsGetByDatasetIdMock,
};
