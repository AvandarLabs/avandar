/**
 * The module mocks and stored values that the `createDatasetMutations` tests
 * share. Import it before the module under test.
 */
import { vi } from "vitest";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { Workspace } from "$/models/Workspace/Workspace";
import type {
  DatasetMutationConfig,
  GoogleSheetsDatasetInsertParams,
} from "@/clients/datasets/DatasetClient/DatasetClient.types";
import type { ILogger } from "@avandar/logger";

const mocks = vi.hoisted(() => {
  return {
    rpcMock: vi.fn(),
    canAccessResourceMock: vi.fn(),
    deleteParquetMock: vi.fn(),
    deleteOriginalFileMock: vi.fn(),
    getLocalDatasetMock: vi.fn(),
    deleteLocalDatasetMock: vi.fn(),
    dropDuckDbTableMock: vi.fn(),
  };
});

/** The outside calls of a mutation, for a test to set or inspect. */
export const datasetMocks = mocks;
vi.mock("$/ServerApiClient", () => {
  return {
    createServerApiClient: () => {
      return { rpc: mocks.rpcMock };
    },
  };
});

vi.mock("@/clients/UserClient", () => {
  return { UserClient: { canAccessResource: mocks.canAccessResourceMock } };
});

vi.mock("@/clients/datasets/LocalDatasetClient/LocalDatasetClient", () => {
  return {
    LocalDatasetClient: {
      dropLocalDataset: vi.fn(),
      getById: mocks.getLocalDatasetMock,
      delete: mocks.deleteLocalDatasetMock,
    },
  };
});

vi.mock("@/clients/DuckDbClient/DuckDbClient", () => {
  return {
    DuckDbClient: {
      dropTable: vi.fn(),
      dropTableViewAndFile: mocks.dropDuckDbTableMock,
    },
  };
});

vi.mock(
  "@/clients/storage/DatasetParquetStorageClient/DatasetParquetStorageClient",
  () => {
    return {
      DatasetParquetStorageClient: { deleteDataset: mocks.deleteParquetMock },
    };
  },
);

vi.mock(
  "@/clients/storage/DatasetOriginalFileStorageClient/DatasetOriginalFileStorageClient",
  () => {
    return {
      DatasetOriginalFileStorageClient: {
        deleteOriginalFile: mocks.deleteOriginalFileMock,
      },
    };
  },
);

function _makeLogger(): ILogger {
  const logger = {
    appendName: () => {
      return logger;
    },
    log: () => {
      return undefined;
    },
    error: () => {
      return undefined;
    },
  };
  return createPartialDoubleForTest<ILogger>(logger);
}

/** A mutation config that returns each stored row as its model. */
export const CONFIG = {
  logger: _makeLogger(),
  parsers: {
    fromDBReadToModelRead: (row: unknown) => {
      return row;
    },
  },
} as DatasetMutationConfig;

/** The values of one Google Sheets insert. */
export const BASE_PARAMS: GoogleSheetsDatasetInsertParams = {
  datasetId: "11111111-1111-4111-8111-111111111111" as Dataset.Id,
  workspaceId: "33333333-3333-4333-8333-333333333333" as Workspace.Id,
  datasetName: "Quarterly numbers",
  datasetDescription: "",
  columns: [],
  rowsToSkip: 0,
  // A Google `sub`, which is what `tokens__google.google_account_id` stores.
  googleAccountId: "108374652910384756291",
  googleDocumentId: "1AbCdEfGhIjKlMnOpQrStUvWxYz0123456789",
};
