import { expect, it } from "vitest";
import { prepareXlsx } from "@/workers/xlsxSniff/prepareXlsx/prepareXlsx";
import {
  IDS,
  mocks,
  mutations,
  makeWorkbookFile,
  makeLoadedResult,
} from "./xlsxRecovery.fixtures";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { LocalDataset } from "@/models/LocalDataset/LocalDataset.types";
import type { Transaction, UpdatingHookContext } from "dexie";

const { AvaDexie } = await import("@/db/dexie/AvaDexie");
const { LocalDatasetSourceCache } = await import("../LocalDatasetSourceCache");
const { runBackgroundParquetTranscoding } =
  await import("../runBackgroundParquetTranscoding/runBackgroundParquetTranscoding");
const { ImportJobsManager } =
  await import("@/clients/datasets/ImportJobsManager/ImportJobsManager");

it("settles an installed source when caller cancellation arrives at commit", async () => {
  const file = makeWorkbookFile();
  const controller = new AbortController();
  const options = { type: "xlsx" as const, sheet: "Todas", rowsToSkip: 2 };
  await LocalDatasetSourceCache.putParsingDataset({
    ...IDS,
    file,
    sourceFileType: "xlsx",
    parseOptions: options,
  });
  await AvaDexie.DB.LocalDataset.update(IDS.datasetId, {
    parseStatus: "ready",
    parquetData: new Blob(["previous"]),
  });
  const hook = (
    _changes: object,
    key: Dataset.Id,
    _row: LocalDataset,
    tx: Transaction,
  ) => {
    if (key === IDS.datasetId) {
      tx.on("complete", () => {
        return controller.abort();
      });
    }
  };
  AvaDexie.DB.LocalDataset.hook("updating", hook);
  try {
    await expect(
      mutations.startXlsxImport({
        ...IDS,
        file,
        parseOptions: options,
        signal: controller.signal,
      }),
    ).rejects.toThrow();
    const row = await AvaDexie.DB.LocalDataset.get(IDS.datasetId);
    expect(row?.parseStatus).toBe("failed");
    expect(await row?.sourceBytes?.arrayBuffer()).toEqual(
      await file.arrayBuffer(),
    );
    expect(mocks.markFailed).toHaveBeenCalledOnce();
    expect(
      (await ImportJobsManager.waitForCompletion(IDS.datasetId))?.status,
    ).toBe("failed");
    expect(mocks.loadPrepared).not.toHaveBeenCalled();
  } finally {
    AvaDexie.DB.LocalDataset.hook.updating.unsubscribe(hook);
  }
});

it.each(["before", "after"] as const)(
  "honors the ready transaction commit point for caller abort (%s)",
  async (boundary) => {
    const file = makeWorkbookFile();
    const controller = new AbortController();
    const options = { type: "xlsx" as const, sheet: "Todas", rowsToSkip: 2 };
    const owner = await LocalDatasetSourceCache.putParsingDataset({
      ...IDS,
      file,
      sourceFileType: "xlsx",
      parseOptions: options,
    });
    const prepared = prepareXlsx({
      bytes: await file.arrayBuffer(),
      maxPreviewRows: 0,
      ...options,
    });
    mocks.loadPrepared.mockResolvedValueOnce(makeLoadedResult(prepared));
    function hook(
      this: UpdatingHookContext<LocalDataset, Dataset.Id>,
      changes: object,
      key: Dataset.Id,
      _row: LocalDataset,
      tx: Transaction,
    ) {
      if (
        key === IDS.datasetId &&
        Reflect.get(changes, "parseStatus") === "ready"
      ) {
        if (boundary === "before") {
          this.onsuccess = () => {
            return controller.abort();
          };
        } else {
          tx.on("complete", () => {
            return controller.abort();
          });
        }
      }
    }
    AvaDexie.DB.LocalDataset.hook("updating", hook);
    try {
      const job = runBackgroundParquetTranscoding({
        ...IDS,
        signal: controller.signal,
        source: { kind: "xlsx", owner, options, prepared, file },
      });
      if (boundary === "before") {
        await expect(job).rejects.toThrow();
        const row = await AvaDexie.DB.LocalDataset.get(IDS.datasetId);
        expect(row?.parseStatus).toBe("failed");
        expect(row?.sourceBytes).toBeDefined();
        expect(row?.parquetData).toBeUndefined();
      } else {
        await expect(job).resolves.toEqual(makeLoadedResult(prepared));
        const row = await AvaDexie.DB.LocalDataset.get(IDS.datasetId);
        expect(row?.parseStatus).toBe("ready");
        expect(await row?.parquetData?.text()).toBe("parquet");
        expect(row?.sourceBytes).toBeUndefined();
        expect(mocks.drop).not.toHaveBeenCalled();
        expect(mocks.markSucceeded).toHaveBeenCalledOnce();
      }
    } finally {
      AvaDexie.DB.LocalDataset.hook.updating.unsubscribe(hook);
    }
  },
);

it("rolls back source replacement and its evictions for a caller abort before commit", async () => {
  const file = makeWorkbookFile();
  const controller = new AbortController();
  const victim = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa" as Dataset.Id;
  const options = { type: "xlsx" as const, sheet: "Todas", rowsToSkip: 2 };
  const owner = await LocalDatasetSourceCache.putParsingDataset({
    ...IDS,
    file,
    sourceFileType: "xlsx",
    parseOptions: options,
  });
  await LocalDatasetSourceCache.putParsingDataset({
    ...IDS,
    datasetId: victim,
    file,
    sourceFileType: "xlsx",
    parseOptions: options,
  });
  const large = {
    size: 1024 * 1024 * 1024,
    type: "application/octet-stream",
  } as Blob;
  await AvaDexie.DB.LocalDataset.update(victim, { sourceBytes: large });
  await AvaDexie.DB.LocalDataset.update(IDS.datasetId, {
    parseStatus: "ready",
    parquetData: new Blob(["previous"]),
  });
  function hook(
    this: UpdatingHookContext<LocalDataset, Dataset.Id>,
    _changes: object,
    key: Dataset.Id,
  ) {
    if (key === IDS.datasetId) {
      this.onsuccess = () => {
        return controller.abort();
      };
    }
  }
  AvaDexie.DB.LocalDataset.hook("updating", hook);
  try {
    await expect(
      mutations.startXlsxImport({
        ...IDS,
        file,
        parseOptions: options,
        signal: controller.signal,
      }),
    ).rejects.toThrow();
    const row = await AvaDexie.DB.LocalDataset.get(IDS.datasetId);
    expect(row?.importOwner).toBe(owner);
    expect(row?.parseStatus).toBe("ready");
    expect(await row?.parquetData?.text()).toBe("previous");
    expect(
      (await AvaDexie.DB.LocalDataset.get(victim))?.sourceBytes?.size,
    ).toBe(large.size);
    expect(mocks.loadPrepared).not.toHaveBeenCalled();
  } finally {
    AvaDexie.DB.LocalDataset.hook.updating.unsubscribe(hook);
  }
});

it("still honors an explicit drop after the ready write commits", async () => {
  const file = makeWorkbookFile();
  const options = { type: "xlsx" as const, sheet: "Todas", rowsToSkip: 2 };
  const owner = await LocalDatasetSourceCache.putParsingDataset({
    ...IDS,
    file,
    sourceFileType: "xlsx",
    parseOptions: options,
  });
  const prepared = prepareXlsx({
    bytes: await file.arrayBuffer(),
    maxPreviewRows: 0,
    ...options,
  });
  mocks.loadPrepared.mockResolvedValueOnce(makeLoadedResult(prepared));
  const dropped = Promise.withResolvers<void>();
  const hook = (
    changes: object,
    key: Dataset.Id,
    _row: LocalDataset,
    tx: Transaction,
  ) => {
    if (
      key === IDS.datasetId &&
      Reflect.get(changes, "parseStatus") === "ready"
    ) {
      tx.on("complete", () => {
        void mutations
          .dropLocalDataset({ datasetId: IDS.datasetId })
          .then(dropped.resolve, dropped.reject);
      });
    }
  };
  AvaDexie.DB.LocalDataset.hook("updating", hook);
  try {
    await expect(
      runBackgroundParquetTranscoding({
        ...IDS,
        source: { kind: "xlsx", owner, options, prepared, file },
      }),
    ).rejects.toThrow("discarded");
    await dropped.promise;
    expect(await AvaDexie.DB.LocalDataset.get(IDS.datasetId)).toBeUndefined();
    expect(
      await ImportJobsManager.waitForCompletion(IDS.datasetId),
    ).toBeUndefined();
    expect(mocks.markSucceeded).not.toHaveBeenCalled();
    expect(mocks.drop).toHaveBeenCalled();
  } finally {
    AvaDexie.DB.LocalDataset.hook.updating.unsubscribe(hook);
  }
});
