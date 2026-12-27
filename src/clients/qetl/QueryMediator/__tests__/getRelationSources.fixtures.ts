/** Shared mocks and dataset ids for `getRelationSources.test.ts`. */

import { vi } from "vitest";
import { QueryableRelationColumns } from "@/clients/qetl/QueryMediator/QueryableRelationColumns/QueryableRelationColumns";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";

/** CSV ID available to query mediator tests. */
export const CSV_ID = "11111111-1111-4111-8111-111111111111" as Dataset.Id;
/** Xlsx ID available to query mediator tests. */
export const XLSX_ID = "22222222-2222-4222-8222-222222222222" as Dataset.Id;
/** Virtual ID available to query mediator tests. */
export const VIRTUAL_ID = "33333333-3333-4333-8333-333333333333" as Dataset.Id;
/** Open data ID available to query mediator tests. */
export const OPEN_DATA_ID =
  "44444444-4444-4444-8444-444444444444" as Dataset.Id;
/** Google sheets ID available to query mediator tests. */
export const GOOGLE_SHEETS_ID =
  "55555555-5555-4555-8555-555555555555" as Dataset.Id;
/** Missing ID available to query mediator tests. */
export const MISSING_ID = "66666666-6666-4666-8666-666666666666" as Dataset.Id;
/** Postgres table ID available to query mediator tests. */
export const POSTGRES_TABLE_ID =
  "88888888-8888-4888-8888-888888888888" as Dataset.Id;

/** Dataset get all mock available to query mediator tests. */
const {
  datasetGetAllMock,
  csvGetAllMock,
  xlsxGetAllMock,
  virtualGetAllMock,
  openDataGetAllMock,
  googleSheetsGetAllMock,
  postgresTableGetAllMock,
} = vi.hoisted(() => {
  return {
    datasetGetAllMock: vi.fn(),
    csvGetAllMock: vi.fn(),
    xlsxGetAllMock: vi.fn(),
    virtualGetAllMock: vi.fn(),
    openDataGetAllMock: vi.fn(),
    googleSheetsGetAllMock: vi.fn(),
    postgresTableGetAllMock: vi.fn(),
  };
});

function _withCacheChain(getAll: ReturnType<typeof vi.fn>) {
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

vi.mock("@/clients/datasets/DatasetClient/DatasetClient", () => {
  return { DatasetClient: _withCacheChain(datasetGetAllMock) };
});

vi.mock("@/clients/datasets/source-datasets/CsvFileDatasetClient", () => {
  return { CsvFileDatasetClient: _withCacheChain(csvGetAllMock) };
});

vi.mock("@/clients/datasets/source-datasets/XlsxFileDatasetClient", () => {
  return { XlsxFileDatasetClient: _withCacheChain(xlsxGetAllMock) };
});

vi.mock("@/clients/datasets/source-datasets/VirtualDatasetClient", () => {
  return {
    VirtualDatasetClient: {
      ..._withCacheChain(virtualGetAllMock),
      getAll: virtualGetAllMock,
      getClientName: () => {
        return "VirtualDataset";
      },
      QueryKeys: {
        getAll: (filters: unknown) => {
          return ["VirtualDataset", "getAll", filters];
        },
      },
    },
  };
});

vi.mock("@/clients/datasets/source-datasets/OpenDataDatasetClient", () => {
  return { OpenDataDatasetClient: _withCacheChain(openDataGetAllMock) };
});

vi.mock("@/clients/datasets/source-datasets/GoogleSheetsDatasetClient", () => {
  return {
    GoogleSheetsDatasetClient: _withCacheChain(googleSheetsGetAllMock),
  };
});

vi.mock("@/clients/datasets/source-datasets/PostgresTableDatasetClient", () => {
  return {
    PostgresTableDatasetClient: _withCacheChain(postgresTableGetAllMock),
  };
});

/** Resets every mocked source-dataset client to return empty lists. */
export function resetRelationSourcesMocks(): void {
  vi.clearAllMocks();
  QueryableRelationColumns.clear();
  datasetGetAllMock.mockResolvedValue([]);
  csvGetAllMock.mockResolvedValue([]);
  xlsxGetAllMock.mockResolvedValue([]);
  virtualGetAllMock.mockResolvedValue([]);
  openDataGetAllMock.mockResolvedValue([]);
  googleSheetsGetAllMock.mockResolvedValue([]);
  postgresTableGetAllMock.mockResolvedValue([]);
}

export {
  csvGetAllMock,
  datasetGetAllMock,
  googleSheetsGetAllMock,
  openDataGetAllMock,
  postgresTableGetAllMock,
  virtualGetAllMock,
  xlsxGetAllMock,
};
