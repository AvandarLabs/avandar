import "fake-indexeddb/auto";
import { Model } from "@avandar/models";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { openLocalDatasetRecords } from "@/clients/datasets/LocalDatasetClient/__tests__/openLocalDatasetRecords";
import {
  getReconcilableColumnsByOriginalName,
  makeTranscodeCompletionUpdateFromParquet,
  runBackgroundParquetTranscoding,
} from "@/clients/datasets/LocalDatasetClient/runBackgroundParquetTranscoding";
import { LOCAL_STORE_HARNESSES } from "@/clients/localRecords/__tests__/LocalStoreHarnesses";
import type { DictionaryBinding } from "$/models/dataDictionaries/DictionaryBinding/DictionaryBinding";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetId } from "$/models/datasets/Dataset/Dataset.types";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { UserId } from "$/models/User/User.types";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { WorkspaceId } from "$/models/Workspace/Workspace.types";

const mocks = vi.hoisted(() => {
  return {
    loadCsv: vi.fn(),
    notifySuccess: vi.fn(),
    notifyWarning: vi.fn(),
    notifyError: vi.fn(),
  };
});

vi.mock("@/clients/DuckDbClient/DuckDbClient", () => {
  return { DuckDbClient: { loadCsv: mocks.loadCsv } };
});
vi.mock("@/utils/notifications/notify", () => {
  return {
    notifySuccess: mocks.notifySuccess,
    notifyWarning: mocks.notifyWarning,
    notifyError: mocks.notifyError,
  };
});
vi.mock("@/clients/datasets/ImportJobsManager", () => {
  return {
    ImportJobsManager: {
      startJob: vi.fn(),
      markSucceeded: vi.fn(),
      markFailed: vi.fn(),
      clearJob: vi.fn(),
    },
  };
});
vi.mock("@/clients/datasets/DatasetClient/DatasetClient", () => {
  return {
    DatasetClient: {
      getOne: vi.fn().mockResolvedValue(undefined),
    },
  };
});

const datasetId = "77777777-7777-4777-8777-777777777777" as DatasetId;
const workspaceId = "22222222-2222-4222-8222-222222222222" as WorkspaceId;
const userId = "33333333-3333-4333-8333-333333333333" as UserId;

describe("makeTranscodeCompletionUpdateFromParquet", () => {
  it("clears sourceBytes for an unpinned row", () => {
    const parquetData = new Blob(["parquet"]);
    const update = makeTranscodeCompletionUpdateFromParquet({
      parquetData,
      isSourcePinned: false,
    });

    expect(update.parquetData).toBe(parquetData);
    expect(update.parseStatus).toBe("ready");
    expect(update.sourceBytes).toBeUndefined();
    expect(update.lastSourceAccessedAt).toBeUndefined();
    expect(update).toHaveProperty("sourceBytes");
    expect(update).toHaveProperty("lastSourceAccessedAt");
  });

  it("omits the sourceBytes key entirely for a pinned row", () => {
    const parquetData = new Blob(["parquet"]);
    const update = makeTranscodeCompletionUpdateFromParquet({
      parquetData,
      isSourcePinned: true,
    });

    expect(update.parquetData).toBe(parquetData);
    expect(update.parseStatus).toBe("ready");
    // An update clears a column that is explicitly passed as `undefined`.
    // Asserting `toBeUndefined()` here would pass even if the implementation
    // wrongly included `sourceBytes: undefined`, which would delete the very
    // bytes we're trying to protect. Only `not.toHaveProperty` proves the key
    // is absent.
    expect(update).not.toHaveProperty("sourceBytes");
    expect(update).not.toHaveProperty("lastSourceAccessedAt");
  });
});

describe.each(LOCAL_STORE_HARNESSES)(
  "makeTranscodeCompletionUpdateFromParquet on $name",
  (harness) => {
    beforeEach(async () => {
      await harness.reset();
    });

    it("preserves a pinned row's sourceBytes end-to-end through a stored update", async () => {
      // NOTE: fake-indexeddb's structured clone (under jsdom's `Blob`) does not
      // round-trip a Blob's internal data faithfully. `.size`/`.text()` on a
      // Blob read back out of the fake store are unreliable (see the same
      // caveat in LocalDatasetParsers.test.ts). So this test proves retention
      // the way the rest of this codebase's Dexie tests do: by asserting the
      // `sourceBytes` key itself survives the update untouched, corroborated
      // by the plain-number `sourceFileSize` field recorded alongside it.
      const sourceBytes = new Blob([new Uint8Array(64)]);
      await harness.seed("LocalDataset", [
        {
          datasetId,
          workspaceId,
          userId,
          parquetData: undefined,
          parseStatus: "parsing",
          parseStartedAt: 1_700_000_000_000,
          parseFailedReason: undefined,
          sourceBytes,
          sourceFileName: "contract.pdf",
          sourceFileType: "pdf",
          sourceFileSize: sourceBytes.size,
          lastSourceAccessedAt: 1_700_000_000_000,
          isSourcePinned: true,
          parseOptions: undefined,
        },
      ]);

      const parquetData = new Blob(["parquet-bytes"]);
      const update = makeTranscodeCompletionUpdateFromParquet({
        parquetData,
        isSourcePinned: true,
      });
      await openLocalDatasetRecords(harness.open(userId)).update({
        id: datasetId,
        data: update,
      });

      const [row] = await harness.getRows("LocalDataset");
      expect(row?.parseStatus).toBe("ready");
      expect(row?.parquetData).toBeDefined();
      expect(row).toHaveProperty("sourceBytes");
      expect(row?.sourceBytes).toBeDefined();
      expect(row?.sourceFileSize).toBe(64);
    });
  },
);

describe("getReconcilableColumnsByOriginalName", () => {
  function _makeColumn({
    name,
    dictionaryBindingId,
  }: {
    name: string;
    dictionaryBindingId: DictionaryBinding.Id | undefined;
  }): DatasetColumn.T {
    return Model.make("DatasetColumn", {
      id: `${name}-id` as DatasetColumn.Id,
      datasetId: "33333333-3333-4333-8333-333333333333" as Dataset.Id,
      workspaceId: "44444444-4444-4444-8444-444444444444" as Workspace.Id,
      createdAt: "2026-11-13T00:00:00.000Z",
      updatedAt: "2026-11-13T00:00:00.000Z",
      name,
      originalName: "GENDER",
      originalDataType: "BIGINT",
      detectedDataType: "BIGINT",
      dataType: "varchar",
      description: undefined,
      columnIdx: 0,
      dictionaryBindingId,
    });
  }

  it("keeps the converted column, not its keep-original copy", () => {
    const gender = _makeColumn({
      name: "GENDER",
      dictionaryBindingId: undefined,
    });
    const copy = _makeColumn({
      name: "GENDER_original",
      dictionaryBindingId:
        "55555555-5555-4555-8555-555555555555" as DictionaryBinding.Id,
    });

    const byName = getReconcilableColumnsByOriginalName([gender, copy]);

    expect(byName.get("GENDER")).toBe(gender);
    expect(byName.size).toBe(1);
  });
});

describe.each(LOCAL_STORE_HARNESSES)(
  "runBackgroundParquetTranscoding toasts on $name",
  (harness) => {
    beforeEach(async () => {
      Object.values(mocks).forEach((mock) => {
        mock.mockReset();
      });
      mocks.loadCsv.mockResolvedValue({
        parquetData: new Blob(["parquet"]),
        columns: [],
      });
      await harness.reset();
      await harness.seed("LocalDataset", [
        {
          datasetId,
          workspaceId,
          userId,
          parquetData: undefined,
          parseStatus: "parsing",
          parseStartedAt: 1_700_000_000_000,
          parseFailedReason: undefined,
          sourceBytes: undefined,
          sourceFileName: "mz-adm1.csv",
          sourceFileType: "csv",
          sourceFileSize: 12,
          lastSourceAccessedAt: undefined,
          isSourcePinned: false,
          parseOptions: undefined,
        },
      ]);
    });

    const _runWithDisplayName = async (
      displayName: string | undefined,
    ): Promise<void> => {
      await runBackgroundParquetTranscoding({
        records: openLocalDatasetRecords(harness.open(userId)),
        datasetId,
        workspaceId,
        userId,
        displayName,
        source: {
          kind: "csv",
          file: new File(["a,b\n1,2\n"], "mz-adm1.csv"),
          options: { type: "csv" },
        },
      });
    };

    it("names the dataset when a display name is given", async () => {
      await _runWithDisplayName("Mozambique provinces");

      expect(mocks.notifySuccess).toHaveBeenCalledWith(
        expect.objectContaining({
          message:
            '"Mozambique provinces" finished processing and is ready to use.',
        }),
      );
    });

    it("names the file when no display name is given", async () => {
      await _runWithDisplayName(undefined);

      expect(mocks.notifySuccess).toHaveBeenCalledWith(
        expect.objectContaining({
          message: '"mz-adm1.csv" finished processing and is ready to use.',
        }),
      );
    });

    it("keeps the raw parse error out of the translated message", async () => {
      mocks.loadCsv.mockRejectedValue(new Error("Invalid Input Error: row 4"));

      await expect(_runWithDisplayName("Mozambique provinces")).rejects.toThrow(
        "Invalid Input Error: row 4",
      );

      expect(mocks.notifyError).toHaveBeenCalledWith({
        title: "Dataset failed to process",
        message: '"Mozambique provinces" could not be parsed.',
        detail: "Invalid Input Error: row 4",
      });
    });

    it("tracks active conversions in UploadsInProgress until they resolve or reject", async () => {
      const { UploadsInProgress } =
        await import("@/lib/offline/UploadsInProgress/UploadsInProgress");
      let finishLoad: (result: {
        parquetData: Blob;
        columns: [];
      }) => void = () => {};
      mocks.loadCsv.mockImplementationOnce(() => {
        return new Promise((resolve) => {
          finishLoad = resolve;
        });
      });

      const firstRun = _runWithDisplayName("Large CSV");
      expect(UploadsInProgress.hasAny()).toBe(true);
      await vi.waitFor(() => {
        expect(mocks.loadCsv).toHaveBeenCalled();
      });
      finishLoad({ parquetData: new Blob(["parquet"]), columns: [] });
      await firstRun;
      expect(UploadsInProgress.hasAny()).toBe(false);

      let failLoad: (error: Error) => void = () => {};
      mocks.loadCsv.mockImplementationOnce(() => {
        return new Promise((_resolve, reject) => {
          failLoad = reject;
        });
      });

      const secondRun = _runWithDisplayName("Broken CSV");
      expect(UploadsInProgress.hasAny()).toBe(true);
      await vi.waitFor(() => {
        expect(mocks.loadCsv).toHaveBeenCalledTimes(2);
      });
      failLoad(new Error("parse error"));
      await expect(secondRun).rejects.toThrow("parse error");
      expect(UploadsInProgress.hasAny()).toBe(false);
    });
  },
);
