import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import * as XLSX from "xlsx";
import "fake-indexeddb/auto";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { DatasetColumnClient } from "@/clients/datasets/DatasetColumnClient";
import { createLocalDatasetMutations } from "@/clients/datasets/LocalDatasetClient/localDatasetMutations";
import { putParsingDataset } from "@/clients/datasets/LocalDatasetClient/localDatasetSourceCache";
import { runBackgroundParquetTranscoding } from "@/clients/datasets/LocalDatasetClient/runBackgroundParquetTranscoding";
import { AvaDexie } from "@/db/dexie/AvaDexie";
import { prepareXlsx } from "@/workers/xlsxSniff/prepareXlsx/prepareXlsx";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { User } from "$/models/User/User";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { PreparedXlsx } from "@/workers/xlsxSniff/prepareXlsx/prepareXlsx";
import type { ILogger } from "@avandar/logger";

const mocks = vi.hoisted(() => {
  return {
    sniff: vi.fn(),
    loadPrepared: vi.fn(),
    loadXlsx: vi.fn(),
    drop: vi.fn().mockResolvedValue(undefined),
    markSucceeded: vi.fn(),
    markFailed: vi.fn(),
    notifySuccess: vi.fn(),
  };
});
vi.mock("@/clients/datasets/xlsxSniff", () => {
  return { sniffXlsxFile: mocks.sniff };
});
vi.mock("@/clients/DuckDbClient/DuckDbClient", () => {
  return {
    DuckDbClient: {
      loadPreparedXlsx: mocks.loadPrepared,
      loadXlsx: mocks.loadXlsx,
      dropTableViewAndFile: mocks.drop,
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
      markFailed: (
        ...args: Parameters<typeof actual.ImportJobsManager.markFailed>
      ) => {
        mocks.markFailed(...args);
        actual.ImportJobsManager.markFailed(...args);
      },
    },
  };
});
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

const IDS = {
  datasetId: "77777777-7777-4777-8777-777777777777" as Dataset.Id,
  workspaceId: "22222222-2222-4222-8222-222222222222" as Workspace.Id,
  userId: "33333333-3333-4333-8333-333333333333" as User.Id,
};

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

const logger = createPartialDoubleForTest<ILogger>({
  appendName: vi.fn(() => {
    return logger;
  }),
  log: vi.fn(),
});
const mutations = createLocalDatasetMutations(logger, vi.fn());

function _loaded(prepared: PreparedXlsx) {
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
    return _loaded(await mocks.sniff({ file, ...options, maxPreviewRows: 0 }));
  });
});
afterAll(async () => {
  await AvaDexie.DB.delete();
});

describe("workbook recovery", () => {
  it.each([true, false])(
    "rejects resync when empty or COPY fails (empty=%s)",
    async (empty) => {
      const names = ["cases", "rate", "day", "at", "flag", "note"];
      const saved = names.map((originalName) => {
        return createPartialDoubleForTest<DatasetColumn.T>({
          originalName,
          dictionaryBindingId: undefined,
        });
      });
      vi.mocked(DatasetColumnClient.getAll).mockResolvedValueOnce(saved);
      mocks.loadPrepared.mockRejectedValueOnce(new Error("COPY failed"));
      await expect(
        mutations.startXlsxImport({
          ...IDS,
          file: _file(),
          requireReady: true,
          parseOptions: {
            sheet: "Todas",
            hasHeader: true,
            rowsToSkip: empty ? 20 : 2,
          },
        }),
      ).rejects.toThrow(empty ? "no data rows" : "COPY failed");
      expect(mocks.markSucceeded).not.toHaveBeenCalled();
      expect(mocks.notifySuccess).not.toHaveBeenCalled();
      if (empty) {
        expect(
          await AvaDexie.DB.LocalDataset.get(IDS.datasetId),
        ).toBeUndefined();
        mocks.loadPrepared.mockReset();
      } else {
        expect(
          (await AvaDexie.DB.LocalDataset.get(IDS.datasetId))?.parseStatus,
        ).toBe("failed");
      }
    },
  );

  it("resumes original bytes without persisting the prepared file", async () => {
    const file = _file();
    mocks.loadPrepared.mockRejectedValueOnce(new Error("interrupted"));
    const preview = await mutations.startXlsxImport({
      ...IDS,
      file,
      parseOptions: { sheet: "Todas", hasHeader: true, rowsToSkip: 2 },
    });
    await vi.waitFor(() => {
      return expect(mocks.markFailed).toHaveBeenCalledTimes(1);
    });
    const row = await AvaDexie.DB.LocalDataset.get(IDS.datasetId);
    expect(row?.parseStatus).toBe("failed");
    expect(row?.parseOptions).toEqual({
      type: "xlsx",
      sheet: "Todas",
      hasHeader: true,
      rowsToSkip: 2,
    });
    expect(row?.sourceFileName).toBe("cases.xlsx");
    expect(await row?.sourceBytes?.arrayBuffer()).toEqual(
      await file.arrayBuffer(),
    );
    expect(row).not.toHaveProperty("prepared");
    expect(preview).not.toHaveProperty("csvFile");
    const prepared = mocks.loadPrepared.mock.calls[0]![0]
      .prepared as PreparedXlsx;
    expect(preview.columns).toEqual(prepared.columns);
    expect(preview.previewRows).toEqual([
      {
        cases: 1,
        rate: 1.25,
        day: "2026-01-05",
        at: "2026-01-05 06:00:00.000",
        flag: false,
        note: "0012",
      },
    ]);
    // The resumed call reads only the cached row and prepares once more.
    const resumed = await mutations.resumeImport({ datasetId: IDS.datasetId });
    expect(mocks.sniff).toHaveBeenCalledTimes(2);
    expect(resumed?.columns).toEqual(preview.columns);
    expect(
      (await AvaDexie.DB.LocalDataset.get(IDS.datasetId))?.parseStatus,
    ).toBe("ready");
    expect(
      (await AvaDexie.DB.LocalDataset.get(IDS.datasetId))?.sourceBytes,
    ).toBeUndefined();
    expect(mocks.markSucceeded).toHaveBeenCalledTimes(1);
    expect(
      await mutations.resumeImport({ datasetId: IDS.datasetId }),
    ).toBeUndefined();
  });

  it("records a failed resume when the saved worksheet no longer exists", async () => {
    const file = _file();
    await AvaDexie.DB.LocalDataset.put({
      ...IDS,
      parseStatus: "parsing",
      parquetData: undefined,
      parseStartedAt: undefined,
      parseFailedReason: undefined,
      lastSourceAccessedAt: undefined,
      sourceBytes: file,
      sourceFileName: file.name,
      sourceFileType: "xlsx",
      sourceFileSize: file.size,
      isSourcePinned: false,
      parseOptions: {
        type: "xlsx",
        sheet: "Missing",
        rowsToSkip: 2,
        hasHeader: true,
      },
    });
    await expect(
      mutations.resumeImport({ datasetId: IDS.datasetId }),
    ).rejects.toThrow();
    const row = await AvaDexie.DB.LocalDataset.get(IDS.datasetId);
    expect(row?.parseStatus).toBe("failed");
    expect(row?.parseFailedReason).toBeTruthy();
    expect(row?.sourceBytes).toBeDefined();
    expect(row?.parquetData).toBeUndefined();
    expect(mocks.markFailed).toHaveBeenCalled();
    expect(mocks.markSucceeded).not.toHaveBeenCalled();
  });

  it("does not report ready when the pending workbook has been discarded", async () => {
    const pending = Promise.withResolvers<ReturnType<typeof _loaded>>();
    mocks.loadPrepared.mockReturnValueOnce(pending.promise);
    const file = _file();
    const prepared = prepareXlsx({
      bytes: await file.arrayBuffer(),
      sheet: "Todas",
      rowsToSkip: 2,
      maxPreviewRows: 200,
    });
    const options = { type: "xlsx" as const, sheet: "Todas", rowsToSkip: 2 };
    await putParsingDataset({
      ...IDS,
      file,
      sourceFileType: "xlsx",
      parseOptions: options,
    });
    const job = runBackgroundParquetTranscoding({
      ...IDS,
      source: { kind: "xlsx", file, options, prepared },
    });
    await vi.waitFor(() => {
      return expect(mocks.loadPrepared).toHaveBeenCalled();
    });
    const dropping = mutations.dropLocalDataset({ datasetId: IDS.datasetId });
    await vi.waitFor(async () => {
      expect(await AvaDexie.DB.LocalDataset.get(IDS.datasetId)).toBeUndefined();
    });
    pending.resolve(_loaded(prepared));
    await expect(job).rejects.toThrow("discarded");
    await dropping;
    expect(mocks.drop).toHaveBeenCalledWith(
      expect.objectContaining({ tableOrViewName: IDS.datasetId }),
    );
    expect(mocks.markSucceeded).not.toHaveBeenCalled();
    expect(await AvaDexie.DB.LocalDataset.get(IDS.datasetId)).toBeUndefined();
    expect(mocks.notifySuccess).not.toHaveBeenCalled();
  });

  it("never caches a failed or cancelled worker result", async () => {
    const file = _file();
    mocks.sniff.mockRejectedValueOnce(new Error("Cannot prepare workbook"));
    await expect(
      mutations.startXlsxImport({
        ...IDS,
        file,
        parseOptions: { sheet: "Todas" },
      }),
    ).rejects.toThrow("Cannot prepare workbook");
    expect(await AvaDexie.DB.LocalDataset.get(IDS.datasetId)).toBeUndefined();
    const pending = Promise.withResolvers<PreparedXlsx>();
    mocks.sniff.mockReturnValueOnce(pending.promise);
    const controller = new AbortController();
    const load = mutations.startXlsxImport({
      ...IDS,
      file,
      parseOptions: { sheet: "Todas" },
      signal: controller.signal,
    });
    controller.abort();
    pending.resolve(
      prepareXlsx({
        bytes: await file.arrayBuffer(),
        sheet: "Todas",
        rowsToSkip: 2,
        maxPreviewRows: 200,
      }),
    );
    await expect(load).rejects.toMatchObject({ name: "AbortError" });
    expect(await AvaDexie.DB.LocalDataset.get(IDS.datasetId)).toBeUndefined();
    expect(mocks.loadPrepared).not.toHaveBeenCalled();
  });

  it("keeps pinned original workbook bytes after a successful resume", async () => {
    const file = _file();
    await AvaDexie.DB.LocalDataset.put({
      ...IDS,
      parseStatus: "parsing",
      parquetData: undefined,
      parseStartedAt: undefined,
      parseFailedReason: undefined,
      lastSourceAccessedAt: undefined,
      sourceBytes: file,
      sourceFileName: file.name,
      sourceFileType: "xlsx",
      sourceFileSize: file.size,
      isSourcePinned: true,
      parseOptions: {
        type: "xlsx",
        sheet: "Todas",
        rowsToSkip: 2,
        hasHeader: true,
      },
    });
    await mutations.resumeImport({ datasetId: IDS.datasetId });
    const row = await AvaDexie.DB.LocalDataset.get(IDS.datasetId);
    expect(row?.parseStatus).toBe("ready");
    expect(await row?.sourceBytes?.arrayBuffer()).toEqual(
      await file.arrayBuffer(),
    );
    expect(row?.isSourcePinned).toBe(true);
  });
});
