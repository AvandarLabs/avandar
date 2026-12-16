/** Shared mocks and helpers for `DatasetParquetWrapper` tests. */

import { vi } from "vitest";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { Concept } from "$/models/ontology/Concept/Concept";
import type { RelationRef } from "$/models/relations/RelationRef/RelationRef";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { ILogger } from "@avandar/logger";

/** Dataset ID available to dataset parquet wrapper tests. */
export const DATASET_ID = "11111111-1111-4111-8111-111111111111" as Dataset.Id;
/** Workspace ID available to dataset parquet wrapper tests. */
export const WORKSPACE_ID =
  "99999999-9999-4999-8999-999999999999" as Workspace.Id;
/** Catalog entry ID available to dataset parquet wrapper tests. */
export const CATALOG_ENTRY_ID = "55555555-5555-4555-8555-555555555555";

/** Dataset ref available to dataset parquet wrapper tests. */
export const DATASET_REF = {
  kind: "dataset",
  id: DATASET_ID,
} as const satisfies RelationRef.T;

/** Concept ref available to dataset parquet wrapper tests. */
export const CONCEPT_REF = {
  kind: "concept",
  id: "22222222-2222-4222-8222-222222222222" as Concept.Id,
} as const satisfies RelationRef.T;

/** Context available to dataset parquet wrapper tests. */
export const CONTEXT = {
  /** Workspace ID used by the dataset parquet wrapper test assertions. */
  workspaceId: WORKSPACE_ID,
  /** Logger used by the dataset parquet wrapper test assertions. */
  /* oxlint-disable-next-line avandar/no-double-assertion --
     console has no ILogger members (isEnabled, setEnabled, appendName,
     setCallerName), so TypeScript cannot prove it is an ILogger. */
  logger: console as unknown as ILogger,
};

/** Catalog entry get one mock available to dataset parquet wrapper tests. */
const {
  catalogEntryGetOneMock,
  csvSourceGetAllMock,
  datasetColumnGetAllMock,
  datasetGetAllMock,
  downloadDatasetMock,
  getImportJobMock,
  localDatasetGetByIdMock,
  openDataSourceGetAllMock,
  pdfSourceGetAllMock,
  waitForImportMock,
  xlsxSourceGetAllMock,
} = vi.hoisted(() => {
  return {
    getImportJobMock: vi.fn(),
    localDatasetGetByIdMock: vi.fn(),
    waitForImportMock: vi.fn(),
    catalogEntryGetOneMock: vi.fn(),
    csvSourceGetAllMock: vi.fn(),
    datasetColumnGetAllMock: vi.fn(),
    datasetGetAllMock: vi.fn(),
    downloadDatasetMock: vi.fn(),
    openDataSourceGetAllMock: vi.fn(),
    pdfSourceGetAllMock: vi.fn(),
    xlsxSourceGetAllMock: vi.fn(),
  };
});

function _cachedClient(fns: Record<string, unknown>): {
  withCache: () => { withEnsureQueryData: () => Record<string, unknown> };
} {
  return {
    withCache: () => {
      return {
        withEnsureQueryData: () => {
          return fns;
        },
      };
    },
  };
}

vi.mock("@/clients/datasets/DatasetClient/DatasetClient", () => {
  return {
    DatasetClient: _cachedClient({ getAll: datasetGetAllMock }),
  };
});

vi.mock("@/clients/datasets/source-datasets/CsvFileDatasetClient", () => {
  return {
    CsvFileDatasetClient: _cachedClient({ getAll: csvSourceGetAllMock }),
  };
});

vi.mock("@/clients/datasets/source-datasets/XlsxFileDatasetClient", () => {
  return {
    XlsxFileDatasetClient: _cachedClient({ getAll: xlsxSourceGetAllMock }),
  };
});

vi.mock("@/clients/datasets/source-datasets/PdfFileDatasetClient", () => {
  return {
    PdfFileDatasetClient: _cachedClient({ getAll: pdfSourceGetAllMock }),
  };
});

vi.mock("@/clients/datasets/source-datasets/OpenDataDatasetClient", () => {
  return {
    OpenDataDatasetClient: _cachedClient({ getAll: openDataSourceGetAllMock }),
  };
});

vi.mock("@/clients/datasets/DatasetColumnClient", () => {
  return {
    DatasetColumnClient: _cachedClient({ getAll: datasetColumnGetAllMock }),
  };
});

vi.mock("@/clients/data-catalog-listings/DataCatalogListingClient", () => {
  return {
    DataCatalogListingClient: { getOne: catalogEntryGetOneMock },
  };
});

vi.mock(
  "@/clients/storage/DatasetParquetStorageClient/DatasetParquetStorageClient",
  () => {
    return {
      DatasetParquetStorageClient: { downloadDataset: downloadDatasetMock },
    };
  },
);

vi.mock("@/clients/datasets/LocalDatasetClient/LocalDatasetClient", () => {
  return {
    LocalDatasetClient: { getById: localDatasetGetByIdMock },
  };
});

vi.mock("@/clients/datasets/ImportJobsManager", () => {
  return {
    ImportJobsManager: {
      getJob: getImportJobMock,
      waitForCompletion: waitForImportMock,
    },
  };
});

/** Mocks `DatasetClient.getAll` with one dataset of the given `sourceType`. */
export function mockDataset(sourceType: Dataset.T["sourceType"]): void {
  datasetGetAllMock.mockResolvedValue([
    {
      id: DATASET_ID,
      name: "cases",
      sourceType,
      workspaceId: WORKSPACE_ID,
    },
  ]);
}

/** Resets every client mock to its default resolved value before a test. */
export function resetDatasetParquetWrapperMocks(): void {
  vi.clearAllMocks();
  csvSourceGetAllMock.mockResolvedValue([{ datasetId: DATASET_ID }]);
  xlsxSourceGetAllMock.mockResolvedValue([{ datasetId: DATASET_ID }]);
  pdfSourceGetAllMock.mockResolvedValue([{ datasetId: DATASET_ID }]);
  openDataSourceGetAllMock.mockResolvedValue([
    { datasetId: DATASET_ID, catalogListingId: CATALOG_ENTRY_ID },
  ]);
  datasetColumnGetAllMock.mockResolvedValue([]);
  getImportJobMock.mockReturnValue(undefined);
  localDatasetGetByIdMock.mockResolvedValue(undefined);
}

export {
  catalogEntryGetOneMock,
  csvSourceGetAllMock,
  datasetColumnGetAllMock,
  datasetGetAllMock,
  downloadDatasetMock,
  getImportJobMock,
  localDatasetGetByIdMock,
  openDataSourceGetAllMock,
  pdfSourceGetAllMock,
  waitForImportMock,
  xlsxSourceGetAllMock,
};
