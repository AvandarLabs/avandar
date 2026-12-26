import { describe, expect, it, vi } from "vitest";
import { prepareXlsx } from "@/workers/xlsxSniff/prepareXlsx/prepareXlsx";
import {
  IDS,
  mocks,
  mutations,
  makeWorkbookFile,
  makeLoadedResult,
} from "./xlsxRecovery.fixtures";

const { LocalDatasetSourceCache } =
  await import("@/clients/datasets/LocalDatasetClient/LocalDatasetSourceCache");
const { runBackgroundParquetTranscoding } =
  await import("@/clients/datasets/LocalDatasetClient/runBackgroundParquetTranscoding/runBackgroundParquetTranscoding");
const { DatasetDuckDbCoordinator } =
  await import("@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator");
const { AvaDexie } = await import("@/db/dexie/AvaDexie");

const { default: Dexie } = await import("dexie");

describe("explicit workbook drop and queued resume", () => {
  it("does not publish a successful sniff after explicit drop", async () => {
    const file = makeWorkbookFile();
    const pending = Promise.withResolvers<ReturnType<typeof prepareXlsx>>();
    mocks.sniff.mockReturnValueOnce(pending.promise);
    const start = mutations.startXlsxImport({
      ...IDS,
      file,
      parseOptions: { rowsToSkip: 2 },
    });
    const rejection = expect(start).rejects.toThrow();
    await vi.waitFor(() => {
      return expect(mocks.sniff).toHaveBeenCalled();
    });
    const drop = mutations.dropLocalDataset({ datasetId: IDS.datasetId });
    pending.resolve(
      prepareXlsx({
        bytes: await file.arrayBuffer(),
        rowsToSkip: 2,
        maxPreviewRows: 1,
      }),
    );
    await rejection;
    await drop;
    expect(mocks.loadPrepared).not.toHaveBeenCalled();
    expect(mocks.markSucceeded).not.toHaveBeenCalled();
    expect(await AvaDexie.DB.LocalDataset.get(IDS.datasetId)).toBeUndefined();
  });

  it("drops a source even when a queued resume changes the attempt owner", async () => {
    const file = makeWorkbookFile();
    await LocalDatasetSourceCache.putParsingDataset({
      ...IDS,
      file,
      sourceFileType: "xlsx",
      parseOptions: { type: "xlsx", sheet: "Todas", rowsToSkip: 2 },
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
    const resume = mutations
      .resumeImport({ datasetId: IDS.datasetId })
      .catch(() => {
        return undefined;
      });
    await new Promise((resolve) => {
      return setTimeout(resolve, 20);
    });
    const drop = mutations.dropLocalDataset({ datasetId: IDS.datasetId });
    await new Promise((resolve) => {
      return setTimeout(resolve, 20);
    });
    pending.resolve();
    await holding;
    await resume;
    await drop;
    expect(await AvaDexie.DB.LocalDataset.get(IDS.datasetId)).toBeUndefined();
    expect(mocks.markSucceeded).not.toHaveBeenCalled();
  });

  it("cancels a validated preview while its source installation is pending", async () => {
    const file = makeWorkbookFile();
    const pending = Promise.withResolvers<void>();
    const entered = Promise.withResolvers<void>();
    const toArray = AvaDexie.DB.LocalDataset.toArray.bind(
      AvaDexie.DB.LocalDataset,
    );
    const spy = vi
      .spyOn(AvaDexie.DB.LocalDataset, "toArray")
      .mockImplementationOnce(() => {
        entered.resolve();
        return Dexie.Promise.resolve(Dexie.waitFor(pending.promise)).then(
          () => {
            return toArray();
          },
        );
      });
    const start = mutations.startXlsxImport({
      ...IDS,
      file,
      parseOptions: { rowsToSkip: 2 },
    });
    const rejection = expect(start).rejects.toThrow();
    await entered.promise;
    const drop = Dexie.ignoreTransaction(() => {
      return mutations.dropLocalDataset({ datasetId: IDS.datasetId });
    });
    pending.resolve();
    await rejection;
    await drop;
    expect(
      await Dexie.ignoreTransaction(() => {
        return AvaDexie.DB.LocalDataset.get(IDS.datasetId);
      }),
    ).toBeUndefined();
    expect(mocks.loadPrepared).not.toHaveBeenCalled();
    spy.mockRestore();
  });

  it("does not reclaim a pinned source when a queued resume becomes ready", async () => {
    const file = makeWorkbookFile();
    const options = { type: "xlsx" as const, sheet: "Todas", rowsToSkip: 2 };
    const owner = await LocalDatasetSourceCache.putParsingDataset({
      ...IDS,
      file,
      sourceFileType: "xlsx",
      parseOptions: options,
    });
    await AvaDexie.DB.LocalDataset.update(IDS.datasetId, {
      isSourcePinned: true,
    });
    const pending =
      Promise.withResolvers<ReturnType<typeof makeLoadedResult>>();
    const prepared = prepareXlsx({
      bytes: await file.arrayBuffer(),
      maxPreviewRows: 0,
      ...options,
    });
    mocks.loadPrepared.mockReturnValueOnce(pending.promise);
    const running = runBackgroundParquetTranscoding({
      ...IDS,
      source: { kind: "xlsx", owner, file, options, prepared },
    });
    await vi.waitFor(() => {
      return expect(mocks.loadPrepared).toHaveBeenCalled();
    });
    const resuming = mutations.resumeImport({ datasetId: IDS.datasetId });
    await new Promise((resolve) => {
      return setTimeout(resolve, 20);
    });
    pending.resolve(makeLoadedResult(prepared));
    await running;
    expect(await resuming).toBeUndefined();
    const row = await AvaDexie.DB.LocalDataset.get(IDS.datasetId);
    expect(row?.importOwner).toBe(owner);
    expect(row?.parseStatus).toBe("ready");
    expect(await row?.sourceBytes?.arrayBuffer()).toEqual(
      await file.arrayBuffer(),
    );
    expect(mocks.loadXlsx).not.toHaveBeenCalled();
  });
});
