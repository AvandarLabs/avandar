/** Shared mocks and helpers for `relationCacheProjection.test.ts`. */

import { vi } from "vitest";
import { QueryableRelationColumns } from "@/clients/qetl/QueryMediator/QueryableRelationColumns/QueryableRelationColumns";
import { createInMemoryRelationCache } from "@/clients/qetl/RelationCache/__tests__/createInMemoryRelationCache";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { RelationCacheKey } from "$/models/relations/RelationCacheKey/RelationCacheKey.types";
import type { InMemoryRelationCache } from "@/clients/qetl/RelationCache/__tests__/createInMemoryRelationCache";

/** Dataset ID available to query mediator tests. */
export const DATASET_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa" as Dataset.Id;
/** Principal key available to query mediator tests. */
export const PRINCIPAL_KEY = "w:11111111-1111-4111-8111-111111111111:user";
/** Workspace ID available to query mediator tests. */
export const WORKSPACE_ID = "11111111-1111-4111-8111-111111111111";
/** Concept ID available to query mediator tests. */
export const CONCEPT_ID = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

/** Acquire mock available to query mediator tests. */
const {
  acquireMock,
  datasetColumnGetAllMock,
  datasetGetAllMock,
  getTableOrViewNamesMock,
  loadParquetMock,
  localDatasetGetAllMock,
  localDatasetGetByIdMock,
  projectParquetBlobMock,
  runRawQueryMock,
  sourceDatasetGetAllMock,
} = vi.hoisted(() => {
  return {
    acquireMock: vi.fn(),
    datasetColumnGetAllMock: vi.fn(),
    datasetGetAllMock: vi.fn(),
    getTableOrViewNamesMock: vi.fn(),
    loadParquetMock: vi.fn(),
    localDatasetGetAllMock: vi.fn(),
    localDatasetGetByIdMock: vi.fn(),
    projectParquetBlobMock: vi.fn(),
    runRawQueryMock: vi.fn(),
    sourceDatasetGetAllMock: vi.fn(),
  };
});

vi.mock("@/clients/DuckDbClient/DuckDbClient", () => {
  return {
    DuckDbClient: {
      dropTableViewAndFile: vi.fn(),
      getTableOrViewNames: getTableOrViewNamesMock,
      loadParquet: loadParquetMock,
      projectParquetBlob: projectParquetBlobMock,
      runRawQuery: runRawQueryMock,
    },
  };
});

vi.mock("@/clients/qetl/wrappers/createDefaultRegistry", () => {
  return {
    createDefaultRegistry: () => {
      return {
        resolve: () => {
          return { acquire: acquireMock, name: "dataset" };
        },
        resolveAll: () => {
          return { resolved: [], unresolved: [] };
        },
        wrappers: () => {
          return [];
        },
      };
    },
  };
});

vi.mock("@/clients/datasets/LocalDatasetClient/LocalDatasetClient", () => {
  return {
    LocalDatasetClient: {
      getById: localDatasetGetByIdMock,
      withCache: () => {
        return {
          withEnsureQueryData: () => {
            return { getAll: localDatasetGetAllMock };
          },
        };
      },
    },
  };
});

vi.mock("@/clients/datasets/DatasetClient/DatasetClient", () => {
  return {
    DatasetClient: {
      withCache: () => {
        return {
          withEnsureQueryData: () => {
            return { getAll: datasetGetAllMock };
          },
        };
      },
    },
  };
});

vi.mock("@/clients/datasets/DatasetColumnClient", () => {
  return {
    DatasetColumnClient: {
      QueryKeys: {
        getAll: () => {
          return ["DatasetColumnClient", "getAll"];
        },
      },
      withCache: () => {
        return {
          withEnsureQueryData: () => {
            return { getAll: datasetColumnGetAllMock };
          },
          withFetchQuery: () => {
            return { getAll: datasetColumnGetAllMock };
          },
        };
      },
    },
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
    return (
      await import("@/clients/qetl/QueryMediator/__tests__/noLocationSettingsClient")
    ).NO_LOCATION_SETTINGS_CLIENT_MODULE;
  },
);

vi.mock(
  "@/clients/datasets/GeocodedAddressClient/GeocodedAddressClient",
  async () => {
    return (
      await import("@/clients/qetl/QueryMediator/__tests__/noLocationSettingsClient")
    ).NO_FOUND_LOCATIONS_CLIENT_MODULE;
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

vi.mock("@/clients/datasets/source-datasets/CsvFileDatasetClient", () => {
  return {
    CsvFileDatasetClient: {
      withCache: () => {
        return {
          withEnsureQueryData: () => {
            return { getAll: sourceDatasetGetAllMock };
          },
        };
      },
    },
  };
});

/** Builds a dataset relation cache key for the projection test fixture. */
export function makeProjectionCacheKey(
  columns: readonly string[] | "all",
): RelationCacheKey {
  return {
    principal: PRINCIPAL_KEY,
    relation: { kind: "dataset", id: DATASET_ID },
    definition: undefined,
    sourceVersion: undefined,
    columns,
  };
}

/** Configures mocked CSV source records for the fixture dataset. */
export function mockAcquirableCsvSource(): void {
  datasetGetAllMock.mockResolvedValue([
    {
      id: DATASET_ID,
      name: "projected",
      sourceType: "csv_file",
      workspaceId: WORKSPACE_ID,
    },
  ]);
  sourceDatasetGetAllMock.mockResolvedValue([
    { datasetId: DATASET_ID, delimiter: "," },
  ]);
}

/** Resets every projection mock and returns a fresh in-memory cache. */
export function resetProjectionMocks(): InMemoryRelationCache {
  vi.clearAllMocks();
  const relationCache = createInMemoryRelationCache();
  QueryableRelationColumns.clear();
  getTableOrViewNamesMock.mockResolvedValue([]);
  datasetGetAllMock.mockResolvedValue([]);
  sourceDatasetGetAllMock.mockResolvedValue([]);
  datasetColumnGetAllMock.mockResolvedValue([]);
  localDatasetGetAllMock.mockResolvedValue([]);
  localDatasetGetByIdMock.mockResolvedValue(undefined);
  loadParquetMock.mockResolvedValue({});
  runRawQueryMock.mockResolvedValue({ data: [] });
  acquireMock.mockResolvedValue({
    ref: { kind: "dataset", id: DATASET_ID },
    parquetBlob: new Blob(["acquired"]),
    sourceVersion: undefined,
  });
  projectParquetBlobMock.mockImplementation(
    async ({ parquetBlob }: { parquetBlob: Blob }) => {
      return parquetBlob;
    },
  );
  return relationCache;
}

export {
  acquireMock,
  datasetColumnGetAllMock,
  datasetGetAllMock,
  getTableOrViewNamesMock,
  loadParquetMock,
  localDatasetGetAllMock,
  localDatasetGetByIdMock,
  projectParquetBlobMock,
  runRawQueryMock,
  sourceDatasetGetAllMock,
};
