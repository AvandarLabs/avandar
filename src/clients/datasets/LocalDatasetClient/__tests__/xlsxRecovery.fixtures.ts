import { afterAll, beforeEach, vi } from "vitest";
import * as XLSX from "xlsx";
import "fake-indexeddb/auto";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { createLocalDatasetMutations } from "@/clients/datasets/LocalDatasetClient/localDatasetMutations";
import { AvaDexie } from "@/db/dexie/AvaDexie";
import { prepareXlsx } from "@/workers/xlsxSniff/prepareXlsx/prepareXlsx";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { User } from "$/models/User/User";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { DuckDbLoadXlsxResult } from "@/clients/DuckDbClient/DuckDbClient.types";
import type { PreparedXlsx } from "@/workers/xlsxSniff/prepareXlsx/prepareXlsx";
import type { ILogger } from "@avandar/logger";

/** Shared import spies. */
const mocks = vi.hoisted(() => {
  return {
    sniff: vi.fn(),
    loadPrepared:
      vi.fn<
        (options: Readonly<{ prepared: PreparedXlsx }>) => Promise<unknown>
      >(),
    loadXlsx: vi.fn(),
    drop: vi.fn().mockResolvedValue(undefined),
    getNames: vi.fn().mockResolvedValue([]),
    markSucceeded: vi.fn(),
    markFailed: vi.fn(),
    notifySuccess: vi.fn(),
  };
});
vi.mock("@/clients/datasets/sniffXlsxFile/sniffXlsxFile", () => {
  return { sniffXlsxFile: mocks.sniff };
});
vi.mock("@/clients/DuckDbClient/DuckDbClient", () => {
  return {
    DuckDbClient: {
      loadPreparedXlsx: mocks.loadPrepared,
      loadXlsx: mocks.loadXlsx,
      dropTableViewAndFile: mocks.drop,
      getTableOrViewNames: mocks.getNames,
    },
  };
});
vi.mock(
  "@/clients/datasets/ImportJobsManager/ImportJobsManager",
  async (importOriginal) => {
    const actual =
      await importOriginal<
        typeof import("@/clients/datasets/ImportJobsManager/ImportJobsManager")
      >();
    return {
      ImportJobsManager: {
        ...actual.ImportJobsManager,
        markSucceeded: (
          ...args: Parameters<typeof actual.ImportJobsManager.markSucceeded>
        ) => {
          mocks.markSucceeded(...args);
          actual.ImportJobsManager.markSucceeded(...args);
        },
        markFailed: (
          ...args: Parameters<typeof actual.ImportJobsManager.markFailed>
        ) => {
          mocks.markFailed(...args);
          actual.ImportJobsManager.markFailed(...args);
        },
      },
    };
  },
);
vi.mock("@/utils/notifications/notify", () => {
  return {
    notifySuccess: mocks.notifySuccess,
    notifyWarning: vi.fn(),
    notifyError: vi.fn(),
  };
});
vi.mock("@/clients/datasets/DatasetClient/DatasetClient", () => {
  return {
    DatasetClient: { getOne: vi.fn().mockResolvedValue(undefined) },
  };
});
vi.mock("@/clients/datasets/DatasetColumnClient", () => {
  return {
    DatasetColumnClient: { getAll: vi.fn(), update: vi.fn() },
  };
});

/** Shared local dataset identity. */
export const IDS = {
  /** Workbook ID. */
  datasetId: "77777777-7777-4777-8777-777777777777" as Dataset.Id,
  /** Workspace ID. */
  workspaceId: "22222222-2222-4222-8222-222222222222" as Workspace.Id,
  /** User ID. */
  userId: "33333333-3333-4333-8333-333333333333" as User.Id,
};

/** Creates a workbook with two leading rows and mixed typed fields. */
export function makeWorkbookFile(): File {
  const sheet = XLSX.utils.aoa_to_sheet([
    ["title"],
    ["subtitle"],
    ["cases", "rate", "day", "at", "flag", "note"],
    [1, 1.25, 46027, 46027.25, false, "0012"],
  ]);
  sheet.C4!.z = "yyyy-mm-dd";
  sheet.D4!.z = "yyyy-mm-dd hh:mm";
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, sheet, "Todas");
  return new File(
    [XLSX.write(workbook, { type: "array", bookType: "xlsx" })],
    "cases.xlsx",
  );
}

const logger = createPartialDoubleForTest<ILogger>({
  appendName: vi.fn(() => {
    return logger;
  }),
  log: vi.fn(),
});
/** Actual local dataset mutations under test. */
export const mutations = createLocalDatasetMutations(logger, vi.fn());

/** Builds the mocked load result from the actual prepared sheet. */
export function makeLoadedResult(
  prepared: PreparedXlsx,
): Pick<DuckDbLoadXlsxResult, "type" | "columns" | "numRows" | "parquetData"> {
  return {
    type: "xlsx",
    columns: prepared.columns,
    numRows: prepared.rowCount,
    parquetData: new Blob(["parquet"]),
  };
}

beforeEach(async () => {
  await AvaDexie.DB.open();
  await AvaDexie.DB.LocalDataset.clear();
  vi.clearAllMocks();
  mocks.sniff.mockImplementation(async ({ file, ...options }) => {
    return {
      type: "result",
      ...prepareXlsx({ bytes: await file.arrayBuffer(), ...options }),
    };
  });
  mocks.loadXlsx.mockImplementation(async ({ file, ...options }) => {
    return makeLoadedResult(
      await mocks.sniff({ file, ...options, maxPreviewRows: 0 }),
    );
  });
});
afterAll(async () => {
  await AvaDexie.DB.delete();
});

export { mocks };
