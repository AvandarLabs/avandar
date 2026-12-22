import { describe, expect, it, vi } from "vitest";
import { prepareXlsx } from "@/workers/xlsxSniff/prepareXlsx/prepareXlsx";
import {
  IDS,
  mocks,
  mutations,
  makeWorkbookFile,
  makeLoadedResult,
} from "./xlsxRecovery.fixtures";

const { ImportJobsManager } =
  await import("@/clients/datasets/ImportJobsManager/ImportJobsManager");
const { LocalDatasetSourceCache } =
  await import("@/clients/datasets/LocalDatasetClient/LocalDatasetSourceCache");
const { runBackgroundParquetTranscoding } =
  await import("@/clients/datasets/LocalDatasetClient/runBackgroundParquetTranscoding/runBackgroundParquetTranscoding");
const { DatasetDuckDbCoordinator } =
  await import("@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator");
const { AvaDexie } = await import("@/db/dexie/AvaDexie");

describe("workbook source ownership", () => {
  it("preserves replacement bytes when an independent source owner queues during COPY", async () => {
    const file = makeWorkbookFile();
    const prepared = prepareXlsx({
      bytes: await file.arrayBuffer(),
      sheet: "Todas",
      rowsToSkip: 2,
      maxPreviewRows: 0,
    });
    const parseOptions = {
      type: "xlsx" as const,
      sheet: "Todas",
      rowsToSkip: 2,
    };
    const owner = await LocalDatasetSourceCache.putParsingDataset({
      ...IDS,
      file,
      sourceFileType: "xlsx",
      parseOptions,
    });
    const pending =
      Promise.withResolvers<ReturnType<typeof makeLoadedResult>>();
    mocks.loadPrepared.mockReturnValueOnce(pending.promise);
    const job = runBackgroundParquetTranscoding({
      ...IDS,
      source: { kind: "xlsx", file, options: parseOptions, prepared, owner },
    });
    await vi.waitFor(() => {
      expect(mocks.loadPrepared).toHaveBeenCalled();
    });
    const replacement = new File(["new workbook data"], "new.xlsx");
    const replacing = LocalDatasetSourceCache.putParsingDataset({
      ...IDS,
      file: replacement,
      sourceFileType: "xlsx",
      parseOptions,
    });
    await new Promise((resolve) => {
      setTimeout(resolve, 20);
    });
    pending.resolve(makeLoadedResult(prepared));
    await job.catch(() => {});
    await replacing;
    const row = await AvaDexie.DB.LocalDataset.get(IDS.datasetId);
    expect(await row?.sourceBytes?.text()).toBe("new workbook data");
    expect(row?.parquetData).toBeUndefined();
    expect(row?.parseStatus).toBe("parsing");
  });

  it("does not resume obsolete bytes after a replacement reserves the lease", async () => {
    const file = makeWorkbookFile();
    const parseOptions = {
      type: "xlsx" as const,
      sheet: "Todas",
      rowsToSkip: 2,
    };
    await LocalDatasetSourceCache.putParsingDataset({
      ...IDS,
      file,
      sourceFileType: "xlsx",
      parseOptions,
    });
    const pending = Promise.withResolvers<void>();
    const entered = Promise.withResolvers<void>();
    const holding =
      DatasetDuckDbCoordinator.runCoordinatedDatasetDuckDbOperation({
        datasetIds: [IDS.datasetId],
        operation: async () => {
          entered.resolve();
          await pending.promise;
        },
      });
    await entered.promise;
    const replacing = LocalDatasetSourceCache.putParsingDataset({
      ...IDS,
      file: new File(["replacement bytes"], "other.xlsx"),
      sourceFileType: "xlsx",
      parseOptions,
    });
    const resuming = mutations.resumeImport({ datasetId: IDS.datasetId });
    await new Promise((resolve) => {
      setTimeout(resolve, 20);
    });
    pending.resolve();
    await holding;
    const replacementOwner = await replacing;
    expect(await resuming).toBeUndefined();
    const row = await AvaDexie.DB.LocalDataset.get(IDS.datasetId);
    expect(row?.importOwner).toBe(replacementOwner);
    expect(await row?.sourceBytes?.text()).toBe("replacement bytes");
    expect(mocks.loadXlsx).not.toHaveBeenCalled();
    expect(mocks.loadPrepared).not.toHaveBeenCalled();
  });

  it("settles a queued waiter when acquiring the dataset lease fails", async () => {
    const file = makeWorkbookFile();
    const parseOptions = {
      type: "xlsx" as const,
      sheet: "Todas",
      rowsToSkip: 2,
    };
    const owner = await LocalDatasetSourceCache.putParsingDataset({
      ...IDS,
      file,
      sourceFileType: "xlsx",
      parseOptions,
    });
    const acquired = Promise.withResolvers<never>();
    const spy = vi
      .spyOn(DatasetDuckDbCoordinator, "runCoordinatedDatasetDuckDbOperation")
      .mockReturnValueOnce(acquired.promise);
    const job = runBackgroundParquetTranscoding({
      ...IDS,
      source: { kind: "xlsx", file, options: parseOptions, owner },
    });
    await vi.waitFor(() => {
      expect(ImportJobsManager.getJob(IDS.datasetId)?.status).toBe("running");
    });
    const waiter = ImportJobsManager.waitForCompletion(IDS.datasetId);
    acquired.reject(new Error("lock denied"));
    await expect(job).rejects.toThrow("lock denied");
    expect(
      await Promise.race([
        waiter,
        new Promise((resolve) => {
          setTimeout(() => {
            return resolve("pending");
          }, 20);
        }),
      ]),
    ).not.toBe("pending");
    spy.mockRestore();
  });

  it("discards its local view without changing a replacement owner during COPY", async () => {
    const file = makeWorkbookFile(),
      parseOptions = { type: "xlsx" as const, sheet: "Todas", rowsToSkip: 2 };
    const prepared = prepareXlsx({
      bytes: await file.arrayBuffer(),
      maxPreviewRows: 0,
      ...parseOptions,
    });
    const owner = await LocalDatasetSourceCache.putParsingDataset({
      ...IDS,
      file,
      sourceFileType: "xlsx",
      parseOptions,
    });
    const pending =
      Promise.withResolvers<ReturnType<typeof makeLoadedResult>>();
    mocks.loadPrepared.mockReturnValueOnce(pending.promise);
    const job = runBackgroundParquetTranscoding({
      ...IDS,
      source: { kind: "xlsx", owner, file, options: parseOptions, prepared },
    });
    const rejection = expect(job).rejects.toThrow("discarded");
    await vi.waitFor(() => {
      expect(mocks.loadPrepared).toHaveBeenCalled();
    });
    await AvaDexie.DB.LocalDataset.update(IDS.datasetId, {
      importOwner: "other-tab-source",
      sourceBytes: new Blob(["replacement"]),
      parseStatus: "parsing",
    });
    pending.resolve(makeLoadedResult(prepared));
    await rejection;
    const replacement = await AvaDexie.DB.LocalDataset.get(IDS.datasetId);
    expect(await replacement?.sourceBytes?.text()).toBe("replacement");
    expect(replacement?.parseStatus).toBe("parsing");
    expect(mocks.drop).toHaveBeenCalledWith(
      expect.objectContaining({ tableOrViewName: IDS.datasetId }),
    );
    expect(mocks.markSucceeded).not.toHaveBeenCalled();
  });

  it("settles failure waiters and preserves COPY error when cleanup and failure write reject", async () => {
    const file = makeWorkbookFile(),
      parseOptions = { type: "xlsx" as const, sheet: "Todas", rowsToSkip: 2 };
    const prepared = prepareXlsx({
      bytes: await file.arrayBuffer(),
      maxPreviewRows: 0,
      ...parseOptions,
    });
    const owner = await LocalDatasetSourceCache.putParsingDataset({
      ...IDS,
      file,
      sourceFileType: "xlsx",
      parseOptions,
    });
    const pending =
      Promise.withResolvers<ReturnType<typeof makeLoadedResult>>();
    mocks.loadPrepared.mockReturnValueOnce(pending.promise);
    const job = runBackgroundParquetTranscoding({
      ...IDS,
      source: { kind: "xlsx", owner, file, options: parseOptions, prepared },
    });
    const rejection = expect(job).rejects.toThrow("initial COPY error");
    await vi.waitFor(() => {
      expect(mocks.loadPrepared).toHaveBeenCalled();
    });
    const waiter = ImportJobsManager.waitForCompletion(IDS.datasetId);
    const write = vi
      .spyOn(AvaDexie.DB.LocalDataset, "update")
      .mockRejectedValueOnce(new Error("failure write rejected"));
    mocks.drop.mockRejectedValueOnce(new Error("cleanup rejected"));
    pending.reject(new Error("initial COPY error"));
    await rejection;
    expect((await waiter)?.failureReason).toBe("initial COPY error");
    write.mockRestore();
  });

  it("a queued drop cannot delete replacement data from a pinned row", async () => {
    const file = makeWorkbookFile(),
      parseOptions = { type: "xlsx" as const, sheet: "Todas", rowsToSkip: 2 };
    const owner = await LocalDatasetSourceCache.putParsingDataset({
      ...IDS,
      file,
      sourceFileType: "xlsx",
      parseOptions,
    });
    await AvaDexie.DB.LocalDataset.update(IDS.datasetId, {
      isSourcePinned: true,
    });
    const pending = Promise.withResolvers<void>();
    const entered = Promise.withResolvers<void>();
    const holding =
      DatasetDuckDbCoordinator.runCoordinatedDatasetDuckDbOperation({
        datasetIds: [IDS.datasetId],
        operation: async () => {
          entered.resolve();
          await pending.promise;
        },
      });
    await entered.promise;
    const drop = mutations.dropLocalDataset({
      datasetId: IDS.datasetId,
      expectedOwner: owner,
    });
    await new Promise((resolve) => {
      setTimeout(resolve, 20);
    });
    await AvaDexie.DB.LocalDataset.update(IDS.datasetId, {
      importOwner: `${owner}-replacement`,
      parseStatus: "ready",
      parquetData: new Blob(["new parquet"]),
      sourceBytes: new Blob(["new original"]),
    });
    pending.resolve();
    await holding;
    await drop;
    expect(mocks.drop).not.toHaveBeenCalled();
    expect(
      (await AvaDexie.DB.LocalDataset.get(IDS.datasetId))?.parseStatus,
    ).toBe("ready");
  });
});
