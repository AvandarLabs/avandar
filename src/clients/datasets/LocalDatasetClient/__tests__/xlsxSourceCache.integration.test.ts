import { describe, expect, it, vi } from "vitest";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { prepareXlsx } from "@/workers/xlsxSniff/prepareXlsx/prepareXlsx";
import {
  IDS,
  mocks,
  mutations,
  makeWorkbookFile,
} from "./xlsxRecovery.fixtures";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { PreparedXlsx } from "@/workers/xlsxSniff/prepareXlsx/prepareXlsx";

const { DatasetColumnClient } =
  await import("@/clients/datasets/DatasetColumnClient");
const { LocalDatasetSourceCache } =
  await import("@/clients/datasets/LocalDatasetClient/LocalDatasetSourceCache");
const { AvaDexie } = await import("@/db/dexie/AvaDexie");

describe("workbook validation and source cache", () => {
  it("does not repeat a ready pinned workbook resume", async () => {
    const file = makeWorkbookFile();
    const owner = await LocalDatasetSourceCache.putParsingDataset({
      ...IDS,
      file,
      sourceFileType: "xlsx",
      parseOptions: { type: "xlsx", sheet: "Todas", rowsToSkip: 2 },
    });
    await AvaDexie.DB.LocalDataset.update(IDS.datasetId, {
      isSourcePinned: true,
      parseStatus: "ready",
      parquetData: new Blob(["ready"]),
    });
    expect(
      await mutations.resumeImport({ datasetId: IDS.datasetId }),
    ).toBeUndefined();
    const row = await AvaDexie.DB.LocalDataset.get(IDS.datasetId);
    expect(row?.importOwner).toBe(owner);
    expect(await row?.parquetData?.text()).toBe("ready");
    expect(mocks.loadXlsx).not.toHaveBeenCalled();
  });

  it("does not evict other resume sources when validation rejects or is cancelled", async () => {
    const file = makeWorkbookFile();
    const victim = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa" as Dataset.Id;
    const large = {
      size: 1024 * 1024 * 1024,
      type: "application/octet-stream",
    } as Blob;
    await LocalDatasetSourceCache.putParsingDataset({
      ...IDS,
      datasetId: victim,
      file,
      sourceFileType: "xlsx",
      parseOptions: { type: "xlsx" },
    });
    await AvaDexie.DB.LocalDataset.update(victim, { sourceBytes: large });
    mocks.sniff.mockRejectedValueOnce(new Error("rejected preview"));
    await expect(
      mutations.startXlsxImport({ ...IDS, file, parseOptions: {} }),
    ).rejects.toThrow("rejected preview");
    expect(
      (await AvaDexie.DB.LocalDataset.get(victim))?.sourceBytes?.size,
    ).toBe(large.size);
    const pending = Promise.withResolvers<PreparedXlsx>();
    mocks.sniff.mockReturnValueOnce(pending.promise);
    const controller = new AbortController();
    const start = mutations.startXlsxImport({
      ...IDS,
      file,
      parseOptions: {},
      signal: controller.signal,
    });
    const rejection = expect(start).rejects.toMatchObject({
      name: "AbortError",
    });
    await vi.waitFor(() => {
      return expect(mocks.sniff).toHaveBeenCalledTimes(2);
    });
    controller.abort();
    pending.resolve(
      prepareXlsx({ bytes: await file.arrayBuffer(), maxPreviewRows: 1 }),
    );
    await rejection;
    expect(
      (await AvaDexie.DB.LocalDataset.get(victim))?.sourceBytes?.size,
    ).toBe(large.size);
  });

  it("drops the saved row when cancellation arrives during failing resync preparation", async () => {
    const file = makeWorkbookFile();
    await LocalDatasetSourceCache.putParsingDataset({
      ...IDS,
      file,
      sourceFileType: "xlsx",
      parseOptions: { type: "xlsx" },
    });
    await AvaDexie.DB.LocalDataset.update(IDS.datasetId, {
      parseStatus: "ready",
      parquetData: new Blob(["previous"]),
    });
    vi.mocked(DatasetColumnClient.getAll).mockResolvedValueOnce([
      createPartialDoubleForTest<DatasetColumn.T>({ originalName: "cases" }),
    ]);
    const pending = Promise.withResolvers<PreparedXlsx>();
    mocks.sniff.mockReturnValueOnce(pending.promise);
    const start = mutations.startXlsxImport({
      ...IDS,
      file,
      requireReady: true,
      parseOptions: {},
    });
    const rejection = expect(start).rejects.toThrow();
    await vi.waitFor(() => {
      return expect(mocks.sniff).toHaveBeenCalled();
    });
    const drop = mutations.dropLocalDataset({ datasetId: IDS.datasetId });
    pending.reject(new Error("invalid sheet"));
    await rejection;
    await drop;
    expect(await AvaDexie.DB.LocalDataset.get(IDS.datasetId)).toBeUndefined();
    expect(mocks.markSucceeded).not.toHaveBeenCalled();
  });

  it("accounts for replaced source bytes before evicting an unrelated row", async () => {
    const file = makeWorkbookFile();
    const victim = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa" as Dataset.Id;
    const options = { type: "xlsx" as const };
    await LocalDatasetSourceCache.putParsingDataset({
      ...IDS,
      datasetId: victim,
      file,
      sourceFileType: "xlsx",
      parseOptions: options,
    });
    await LocalDatasetSourceCache.putParsingDataset({
      ...IDS,
      file,
      sourceFileType: "xlsx",
      parseOptions: options,
    });
    const large = {
      size: 512 * 1024 * 1024,
      type: "application/octet-stream",
    } as Blob;
    await AvaDexie.DB.LocalDataset.update(victim, {
      sourceBytes: large,
      lastSourceAccessedAt: 1,
    });
    await AvaDexie.DB.LocalDataset.update(IDS.datasetId, {
      sourceBytes: large,
      lastSourceAccessedAt: 2,
    });
    await LocalDatasetSourceCache.putParsingDataset({
      ...IDS,
      file,
      sourceFileType: "xlsx",
      parseOptions: options,
    });
    expect(
      (await AvaDexie.DB.LocalDataset.get(victim))?.sourceBytes?.size,
    ).toBe(large.size);
    expect(
      (await AvaDexie.DB.LocalDataset.get(IDS.datasetId))?.sourceBytes?.size,
    ).toBe(file.size);
  });
  it("rolls back unrelated evictions if installing validated bytes fails", async () => {
    const file = makeWorkbookFile();
    const victim = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa" as Dataset.Id;
    const options = { type: "xlsx" as const };
    const large = {
      size: 1024 * 1024 * 1024,
      type: "application/octet-stream",
    } as Blob;
    await LocalDatasetSourceCache.putParsingDataset({
      ...IDS,
      datasetId: victim,
      file,
      sourceFileType: "xlsx",
      parseOptions: options,
    });
    await AvaDexie.DB.LocalDataset.update(victim, { sourceBytes: large });
    const put = vi
      .spyOn(AvaDexie.DB.LocalDataset, "put")
      .mockRejectedValueOnce(new Error("quota rejected"));
    try {
      await expect(
        LocalDatasetSourceCache.putParsingDataset({
          ...IDS,
          file,
          sourceFileType: "xlsx",
          parseOptions: options,
        }),
      ).rejects.toThrow("quota rejected");
      expect(
        (await AvaDexie.DB.LocalDataset.get(victim))?.sourceBytes?.size,
      ).toBe(large.size);
      expect(await AvaDexie.DB.LocalDataset.get(IDS.datasetId)).toBeUndefined();
    } finally {
      put.mockRestore();
    }
  });

  it("does not reconcile metadata when a saved preview is cancelled during sniff", async () => {
    const file = makeWorkbookFile();
    const prepared = prepareXlsx({
      bytes: await file.arrayBuffer(),
      rowsToSkip: 2,
      maxPreviewRows: 1,
    });
    vi.mocked(DatasetColumnClient.getAll).mockResolvedValueOnce([
      createPartialDoubleForTest<DatasetColumn.T>({ originalName: "cases" }),
    ]);
    const pending = Promise.withResolvers<PreparedXlsx>();
    mocks.sniff.mockReturnValueOnce(pending.promise);
    const start = mutations.startXlsxImport({
      ...IDS,
      file,
      requireReady: true,
      parseOptions: { rowsToSkip: 2 },
    });
    const rejection = expect(start).rejects.toThrow();
    await vi.waitFor(() => {
      return expect(mocks.sniff).toHaveBeenCalled();
    });
    const drop = mutations.dropLocalDataset({ datasetId: IDS.datasetId });
    pending.resolve(prepared);
    await rejection;
    await drop;
    expect(mocks.loadPrepared).not.toHaveBeenCalled();
    expect(DatasetColumnClient.update).not.toHaveBeenCalled();
    expect(mocks.notifySuccess).not.toHaveBeenCalled();
    expect(await AvaDexie.DB.LocalDataset.get(IDS.datasetId)).toBeUndefined();
  });
});
