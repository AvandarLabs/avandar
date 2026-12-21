import "fake-indexeddb/auto";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import * as XLSX from "xlsx";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { createLocalDatasetMutations } from "@/clients/datasets/LocalDatasetClient/localDatasetMutations";
import { AvaDexie } from "@/db/dexie/AvaDexie";
import { prepareXlsx } from "@/workers/xlsxSniff/prepareXlsx/prepareXlsx";
import { saveXlsxDataset } from "../DatasetImportForm/useSaveDataset/saveXlsxDataset";
import { buildDataSourceMetadataFromLoadResult } from "../ManualUploadView/useLoadManualUploadFile/buildDataSourceMetadataFromLoadResult";
import { loadManualUploadFileResult } from "../ManualUploadView/useLoadManualUploadFile/loadManualUploadFile";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { User } from "$/models/User/User";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { PreparedXlsx } from "@/workers/xlsxSniff/prepareXlsx/prepareXlsx";
import type { ILogger } from "@avandar/logger";

const mocks = vi.hoisted(() => {
  return {
    sniff: vi.fn(),
    loadPrepared: vi.fn(),
    insert: vi.fn(),
    getOne: vi.fn(),
    getAll: vi.fn(),
    update: vi.fn(),
    markSucceeded: vi.fn(),
  };
});
vi.mock("@/clients/datasets/xlsxSniff", () => {
  return { sniffXlsxFile: mocks.sniff };
});
vi.mock("@/clients/DuckDbClient/DuckDbClient", () => {
  return {
    DuckDbClient: { loadPreparedXlsx: mocks.loadPrepared },
  };
});
vi.mock("@/clients/datasets/LocalDatasetClient/LocalDatasetClient", () => {
  return {
    LocalDatasetClient: {
      startXlsxImport: (
        options: Parameters<typeof mutations.startXlsxImport>[0],
      ) => {
        return mutations.startXlsxImport(options);
      },
    },
  };
});
vi.mock("@/clients/datasets/ImportJobsManager", async (importOriginal) => {
  const actual =
    await importOriginal<
      typeof import("@/clients/datasets/ImportJobsManager")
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
    },
  };
});
vi.mock("@/utils/notifications/notify", () => {
  return {
    notifySuccess: vi.fn(),
    notifyWarning: vi.fn(),
    notifyError: vi.fn(),
  };
});
vi.mock("@/clients/datasets/DatasetClient/DatasetClient", () => {
  return {
    DatasetClient: {
      getOne: mocks.getOne,
      insertXlsxFileDataset: mocks.insert,
    },
  };
});
vi.mock("@/clients/datasets/DatasetColumnClient", () => {
  return {
    DatasetColumnClient: { getAll: mocks.getAll, update: mocks.update },
  };
});

const IDS = {
  datasetId: "77777777-7777-4777-8777-777777777777" as Dataset.Id,
  workspaceId: "22222222-2222-4222-8222-222222222222" as Workspace.Id,
  userId: "33333333-3333-4333-8333-333333333333" as User.Id,
};
const logger = createPartialDoubleForTest<ILogger>({
  appendName: vi.fn(() => {
    return logger;
  }),
  log: vi.fn(),
});
const mutations = createLocalDatasetMutations(logger, vi.fn());

function _file(): File {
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

type InsertedColumn = {
  column_idx: number;
  name: string;
  original_name: string;
  original_data_type: string;
  detected_data_type: string;
  data_type: string;
};

beforeEach(async () => {
  await AvaDexie.DB.open();
  await AvaDexie.DB.LocalDataset.clear();
  vi.resetAllMocks();
  mocks.sniff.mockImplementation(async ({ file, ...options }) => {
    return {
      type: "result",
      ...prepareXlsx({ bytes: await file.arrayBuffer(), ...options }),
    };
  });
  mocks.getOne.mockImplementation(async () => {
    return mocks.insert.mock.calls.length ? { id: IDS.datasetId } : undefined;
  });
  mocks.getAll.mockImplementation(async () => {
    return (
      (mocks.insert.mock.calls[0]?.[0]?.columns ?? []) as InsertedColumn[]
    ).map((column, index) => {
      return {
        id: `column-${index}`,
        originalName: column.original_name,
        detectedDataType: column.detected_data_type,
      };
    });
  });
  mocks.insert.mockResolvedValue({ id: IDS.datasetId });
});
afterAll(async () => {
  await AvaDexie.DB.delete();
});

describe("workbook Save order", () => {
  it.each([true, false])(
    "stores the same schema when Save happens before COPY: %s",
    async (saveFirst) => {
      const file = _file();
      const copy = Promise.withResolvers<{
        columns: PreparedXlsx["columns"];
        numRows: number;
        parquetData: Blob;
      }>();
      mocks.loadPrepared.mockReturnValueOnce(copy.promise);
      const loadOptions = {
        type: "xlsx_file" as const,
        file,
        datasetId: IDS.datasetId,
        sheetName: "Todas",
        hasHeader: true,
        numRowsToSkip: 2,
      };
      const loadResult = await loadManualUploadFileResult(loadOptions, {
        workspaceId: IDS.workspaceId,
        userId: IDS.userId,
        onPreviewRows: vi.fn(),
      });
      const metadata = buildDataSourceMetadataFromLoadResult({
        loadResult,
        file,
        loadAndParseOptions: loadOptions,
      });
      if (metadata.sourceType !== "xlsx_file") {
        throw new Error("Expected workbook metadata");
      }
      await vi.waitFor(() => {
        return expect(mocks.loadPrepared).toHaveBeenCalledTimes(1);
      });
      const prepared = mocks.loadPrepared.mock.calls[0]![0]
        .prepared as PreparedXlsx;
      const finishCopy = async () => {
        copy.resolve({
          columns: prepared.columns,
          numRows: prepared.rowCount,
          parquetData: new Blob(["parquet"]),
        });
        await vi.waitFor(() => {
          return expect(mocks.markSucceeded).toHaveBeenCalledTimes(1);
        });
      };
      if (!saveFirst) {
        await finishCopy();
      }
      await saveXlsxDataset({
        context: {
          workspaceId: IDS.workspaceId,
          datasetName: "Workbook",
          datasetDescription: "",
        },
        payload: metadata,
      });
      if (saveFirst) {
        await finishCopy();
      }
      const inserted = mocks.insert.mock.calls[0]![0];
      expect(
        (inserted.columns as InsertedColumn[]).map((c) => {
          return [
            c.column_idx,
            c.name,
            c.original_name,
            c.original_data_type,
            c.detected_data_type,
            c.data_type,
          ];
        }),
      ).toEqual([
        [0, "cases", "cases", "BIGINT", "BIGINT", "bigint"],
        [1, "rate", "rate", "DOUBLE", "DOUBLE", "double"],
        [2, "day", "day", "DATE", "DATE", "date"],
        [3, "at", "at", "TIMESTAMP", "TIMESTAMP", "timestamp"],
        [4, "flag", "flag", "BOOLEAN", "BOOLEAN", "boolean"],
        [5, "note", "note", "VARCHAR", "VARCHAR", "varchar"],
      ]);
      expect(inserted).toMatchObject({
        sheetName: "Todas",
        hasHeader: true,
        rowsToSkip: 2,
      });
      expect(mocks.update).not.toHaveBeenCalled();
      expect(mocks.sniff).toHaveBeenCalledTimes(1);
    },
  );
});
