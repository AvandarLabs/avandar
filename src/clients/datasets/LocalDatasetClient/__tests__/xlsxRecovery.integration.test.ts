import { describe, expect, it, vi } from "vitest";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { sniffXlsxFixture } from "@/clients/DuckDbClient/xlsxParse/__tests__/sniffXlsxFixture";
import {
  IDS,
  mocks,
  mutations,
  makeWorkbookFile,
  makeLoadedResult,
} from "./xlsxRecovery.fixtures";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { PreparedXlsx } from "@/clients/DuckDbClient/xlsxParse/sniffXlsx";

const { DatasetClient } =
  await import("@/clients/datasets/DatasetClient/DatasetClient");
const { DatasetColumnClient } =
  await import("@/clients/datasets/DatasetColumnClient");
const { LocalDatasetSourceCache } =
  await import("@/clients/datasets/LocalDatasetClient/LocalDatasetSourceCache");
const { runBackgroundParquetTranscoding } =
  await import("@/clients/datasets/LocalDatasetClient/runBackgroundParquetTranscoding/runBackgroundParquetTranscoding");
const { AvaDexie } = await import("@/db/dexie/AvaDexie");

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
      if (!empty) {
        mocks.loadPrepared.mockRejectedValueOnce(new Error("COPY failed"));
      }
      await expect(
        mutations.startXlsxImport({
          ...IDS,
          file: makeWorkbookFile(),
          requireReady: true,
          parseOptions: {
            sheet: "Todas",
            hasHeader: true,
            rowsToSkip: empty ? 20 : 2,
          },
        }),
      ).rejects.toMatchObject(
        empty ? { code: "no-data-rows" } : { message: "COPY failed" },
      );
      // Resync reads its preview from the loaded dataset after publication.
      expect(mocks.sniff).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({
          maxPreviewRows: 0,
          expectedOriginalNames: names,
        }),
      );
      expect(mocks.markSucceeded).not.toHaveBeenCalled();
      expect(mocks.notifySuccess).not.toHaveBeenCalled();
      expect(mocks.notifyError).not.toHaveBeenCalled();
      if (empty) {
        expect(
          await AvaDexie.DB.LocalDataset.get(IDS.datasetId),
        ).toBeUndefined();
      } else {
        expect(
          (await AvaDexie.DB.LocalDataset.get(IDS.datasetId))?.parseStatus,
        ).toBe("failed");
      }
    },
  );

  it("retains the previous ready workbook when replacement preparation fails", async () => {
    await AvaDexie.DB.LocalDataset.put({
      ...IDS,
      importOwner: "old-source",
      parseStatus: "ready",
      parquetData: new Blob(["previous parquet"]),
      sourceBytes: new Blob(["previous original"]),
      sourceFileType: "xlsx",
      sourceFileName: "previous.xlsx",
      sourceFileSize: new Blob(["previous original"]).size,
      parseStartedAt: undefined,
      parseFailedReason: undefined,
      lastSourceAccessedAt: undefined,
      parseOptions: { type: "xlsx", sheet: "Todas", rowsToSkip: 2 },
      isSourcePinned: true,
    });
    const file = makeWorkbookFile();
    vi.mocked(DatasetColumnClient.getAll).mockResolvedValueOnce([
      createPartialDoubleForTest<DatasetColumn.T>({ originalName: "cases" }),
    ]);
    await expect(
      mutations.startXlsxImport({
        ...IDS,
        file,
        requireReady: true,
        parseOptions: { sheet: "Missing", rowsToSkip: 2, hasHeader: true },
      }),
    ).rejects.toThrow();
    const row = await AvaDexie.DB.LocalDataset.get(IDS.datasetId);
    expect(row?.parseStatus).toBe("ready");
    expect(await row?.parquetData?.text()).toBe("previous parquet");
    expect(await row?.sourceBytes?.text()).toBe("previous original");
  });

  it("resumes original bytes without persisting the prepared file", async () => {
    const file = makeWorkbookFile();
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
    expect(preview).not.toHaveProperty("parquetData");
    const prepared = mocks.loadPrepared.mock.calls[0]![0].prepared;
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

  it.each([false, true])(
    "records a failed resume when the worksheet no longer exists (catalog=%s)",
    async (hasCatalog) => {
      if (hasCatalog) {
        vi.mocked(DatasetClient.getOne).mockResolvedValueOnce(
          createPartialDoubleForTest<Dataset.T>({ id: IDS.datasetId }),
        );
        vi.mocked(DatasetColumnClient.getAll).mockResolvedValueOnce([
          createPartialDoubleForTest<DatasetColumn.T>({
            originalName: "cases",
          }),
        ]);
      }
      const file = makeWorkbookFile();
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
      expect(row?.parseFailedReason).toContain("not in this workbook");
      expect(mocks.notifyError).toHaveBeenCalledExactlyOnceWith({
        title: 'Could not import "cases.xlsx"',
        message: row?.parseFailedReason,
      });
      expect(row?.sourceBytes).toBeDefined();
      expect(row?.parquetData).toBeUndefined();
      expect(mocks.markFailed).toHaveBeenCalled();
      expect(mocks.markSucceeded).not.toHaveBeenCalled();
    },
  );

  it("does not report ready when the pending workbook has been discarded", async () => {
    const pending =
      Promise.withResolvers<ReturnType<typeof makeLoadedResult>>();
    mocks.loadPrepared.mockReturnValueOnce(pending.promise);
    const file = makeWorkbookFile();
    const prepared = await sniffXlsxFixture({
      sheet: "Todas",
      rowsToSkip: 2,
      maxPreviewRows: 200,
    });
    const options = { type: "xlsx" as const, sheet: "Todas", rowsToSkip: 2 };
    const owner = await LocalDatasetSourceCache.putParsingDataset({
      ...IDS,
      file,
      sourceFileType: "xlsx",
      parseOptions: options,
    });
    const job = runBackgroundParquetTranscoding({
      ...IDS,
      source: { kind: "xlsx", file, options, prepared, owner },
    });
    await vi.waitFor(() => {
      return expect(mocks.loadPrepared).toHaveBeenCalled();
    });
    const dropping = mutations.dropLocalDataset({ datasetId: IDS.datasetId });
    pending.resolve(makeLoadedResult(prepared));
    await expect(job).rejects.toThrow("discarded");
    await dropping;
    expect(mocks.drop).toHaveBeenCalledWith(
      expect.objectContaining({ tableOrViewName: IDS.datasetId }),
    );
    expect(mocks.markSucceeded).not.toHaveBeenCalled();
    expect(await AvaDexie.DB.LocalDataset.get(IDS.datasetId)).toBeUndefined();
    expect(mocks.notifySuccess).not.toHaveBeenCalled();
  });

  it("never caches a failed or cancelled read", async () => {
    const file = makeWorkbookFile();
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
      await sniffXlsxFixture({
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
    const file = makeWorkbookFile();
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
