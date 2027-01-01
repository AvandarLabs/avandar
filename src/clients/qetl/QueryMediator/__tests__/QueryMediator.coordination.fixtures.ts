/** Shared mocks and helpers for `QueryMediator.coordination.test.ts`. */

import { vi } from "vitest";
import { createInMemoryRelationCache } from "@/clients/qetl/RelationCache/__tests__/createInMemoryRelationCache";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { InMemoryRelationCache } from "@/clients/qetl/RelationCache/__tests__/createInMemoryRelationCache";

/** Dataset ID available to query mediator tests. */
export const DATASET_ID = "22222222-2222-4222-8222-222222222222" as Dataset.Id;
/** Virtual dataset ID available to query mediator tests. */
export const VIRTUAL_DATASET_ID =
  "33333333-3333-4333-8333-333333333333" as Dataset.Id;
/** Second virtual dataset ID available to query mediator tests. */
export const SECOND_VIRTUAL_DATASET_ID =
  "44444444-4444-4444-8444-444444444444" as Dataset.Id;
/** Principal key available to query mediator tests. */
export const PRINCIPAL_KEY = "w:11111111-1111-4111-8111-111111111111:user";

/** Deferred promise handle for sequencing coordination tests. */
export type Deferred = {
  promise: Promise<void>;
  resolve: () => void;
};

/** Creates a deferred promise with its resolve trigger. */
export function createDeferred(): Deferred {
  let resolvePromise = () => {};
  const promise = new Promise<void>((resolve) => {
    resolvePromise = resolve;
  });
  return { promise, resolve: resolvePromise };
}

/** Dataset column get all mock available to query mediator tests. */
const {
  datasetColumnGetAllMock,
  datasetGetAllMock,
  getTableOrViewNamesMock,
  loadParquetMock,
  localDatasetGetByIdMock,
  localDatasetGetAllMock,
  runRawQueryMock,
  sourceDatasetGetAllMock,
} = vi.hoisted(() => {
  return {
    datasetColumnGetAllMock: vi.fn(),
    datasetGetAllMock: vi.fn(),
    getTableOrViewNamesMock: vi.fn(),
    loadParquetMock: vi.fn(),
    localDatasetGetByIdMock: vi.fn(),
    localDatasetGetAllMock: vi.fn(),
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
      runRawQuery: runRawQueryMock,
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

vi.mock("@/clients/datasets/source-datasets/VirtualDatasetClient", () => {
  return {
    VirtualDatasetClient: {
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

/** Resets every mock and returns a fresh in-memory relation cache. */
export function resetCoordinationMocks(): InMemoryRelationCache {
  vi.clearAllMocks();
  const relationCache = createInMemoryRelationCache();
  datasetGetAllMock.mockReset();
  sourceDatasetGetAllMock.mockReset();
  getTableOrViewNamesMock.mockResolvedValue([DATASET_ID]);
  localDatasetGetAllMock.mockResolvedValue([]);
  localDatasetGetByIdMock.mockResolvedValue(undefined);
  datasetColumnGetAllMock.mockResolvedValue([]);
  datasetGetAllMock.mockResolvedValue([]);
  loadParquetMock.mockResolvedValue({});
  sourceDatasetGetAllMock.mockResolvedValue([]);
  return relationCache;
}

export {
  datasetColumnGetAllMock,
  datasetGetAllMock,
  getTableOrViewNamesMock,
  loadParquetMock,
  localDatasetGetAllMock,
  localDatasetGetByIdMock,
  runRawQueryMock,
  sourceDatasetGetAllMock,
};
