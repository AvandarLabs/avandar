import "fake-indexeddb/auto";
import { Model } from "@avandar/models";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { makeTranscodeCompletionUpdateFromParquet } from "@/clients/datasets/LocalDatasetClient/runBackgroundParquetTranscoding/makeTranscodeCompletionUpdateFromParquet";
import { runBackgroundParquetTranscoding } from "@/clients/datasets/LocalDatasetClient/runBackgroundParquetTranscoding/runBackgroundParquetTranscoding";
import { getColumnReplacementsFromColumns } from "@/clients/qetl/QueryMediator/relationLoading/getColumnReplacementsFromColumns/getColumnReplacementsFromColumns";
import {
  AvaDexieVersionManager,
  CURRENT_AVA_DEXIE_VERSION,
} from "@/db/dexie/dexieVersions/dexieVersions";
import { LocalDatasetSourceCache } from "../LocalDatasetSourceCache";
import type { DictionaryBinding } from "$/models/dataDictionaries/DictionaryBinding/DictionaryBinding";
import type { DatasetId } from "$/models/datasets/Dataset/Dataset.types";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { UserId } from "$/models/User/User.types";
import type { WorkspaceId } from "$/models/Workspace/Workspace.types";

const mocks = vi.hoisted(() => {
  return {
    loadCsv: vi.fn(),
    loadPrepared: vi.fn(),
    loadParquet: vi.fn().mockResolvedValue({ numRows: 1 }),
    getDataset: vi.fn(),
    getColumns: vi.fn(),
    updateColumn: vi.fn(),
    notifySuccess: vi.fn(),
    notifyWarning: vi.fn(),
    notifyError: vi.fn(),
  };
});

vi.mock("@/clients/DuckDbClient/DuckDbClient", () => {
  return {
    DuckDbClient: {
      loadCsv: mocks.loadCsv,
      loadPreparedXlsx: mocks.loadPrepared,
      loadParquet: mocks.loadParquet,
      dropTableViewAndFile: vi.fn().mockResolvedValue(undefined),
    },
  };
});
vi.mock("@/utils/notifications/notify", () => {
  return {
    notifySuccess: mocks.notifySuccess,
    notifyWarning: mocks.notifyWarning,
    notifyError: mocks.notifyError,
  };
});
vi.mock("@/clients/datasets/DatasetClient/DatasetClient", () => {
  return {
    DatasetClient: {
      getOne: mocks.getDataset,
    },
  };
});

vi.mock("@/clients/datasets/DatasetColumnClient", () => {
  return {
    DatasetColumnClient: {
      getAll: mocks.getColumns,
      update: mocks.updateColumn,
    },
  };
});

vi.mock(
  "@/lib/dataDictionaries/loadColumnReplacements/LoadColumnReplacements",
  () => {
    return {
      LoadColumnReplacements: {
        loadSavedXlsxProjection: (options: {
          columns: DatasetColumn.T[];
          physicalColumns: Parameters<
            typeof getColumnReplacementsFromColumns
          >[0]["physicalColumns"];
        }) => {
          return getColumnReplacementsFromColumns({
            columns: options.columns,
            physicalColumns: options.physicalColumns,
          });
        },
      },
    };
  },
);
const db = AvaDexieVersionManager.getVersion(CURRENT_AVA_DEXIE_VERSION);

const datasetId = "77777777-7777-4777-8777-777777777777" as DatasetId;
const workspaceId = "22222222-2222-4222-8222-222222222222" as WorkspaceId;
const userId = "33333333-3333-4333-8333-333333333333" as UserId;

beforeEach(async () => {
  await db.open();
  await db.LocalDataset.clear();
});

afterAll(async () => {
  await db.delete();
});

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
    // Dexie's `update()` treats an explicitly-passed `undefined` value as a
    // delete instruction for that key. Asserting `toBeUndefined()` here would
    // pass even if the implementation wrongly included
    // `sourceBytes: undefined`, which would delete the very bytes we're
    // trying to protect. Only `not.toHaveProperty` proves the key is absent.
    expect(update).not.toHaveProperty("sourceBytes");
    expect(update).not.toHaveProperty("lastSourceAccessedAt");
  });

  it("preserves a pinned row's sourceBytes end-to-end through a real Dexie update", async () => {
    // NOTE: fake-indexeddb's structured clone (under jsdom's `Blob`) does not
    // round-trip a Blob's internal data faithfully; `.size`/`.text()` on a
    // Blob read back out of the fake store are unreliable (see the same
    // caveat in LocalDatasetParsers.test.ts). So this test proves retention
    // the way the rest of this codebase's Dexie tests do: by asserting the
    // `sourceBytes` key itself survives the update untouched, corroborated
    // by the plain-number `sourceFileSize` field recorded alongside it.
    const sourceBytes = new Blob([new Uint8Array(64)]);
    await db.LocalDataset.put({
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
    });

    const parquetData = new Blob(["parquet-bytes"]);
    const update = makeTranscodeCompletionUpdateFromParquet({
      parquetData,
      isSourcePinned: true,
    });
    await db.LocalDataset.update(datasetId, update);

    const row = await db.LocalDataset.get(datasetId);
    expect(row?.parseStatus).toBe("ready");
    expect(row?.parquetData).toBeDefined();
    expect(row).toHaveProperty("sourceBytes");
    expect(row?.sourceBytes).toBeDefined();
    expect(row?.sourceFileSize).toBe(64);
  });
});

describe("runBackgroundParquetTranscoding toasts", () => {
  beforeEach(async () => {
    Object.values(mocks).forEach((mock) => {
      mock.mockReset();
    });
    mocks.loadCsv.mockResolvedValue({
      parquetData: new Blob(["parquet"]),
      columns: [],
    });
    await db.LocalDataset.put({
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
    });
  });

  async function _runWithDisplayName(
    displayName: string | undefined,
  ): Promise<void> {
    await runBackgroundParquetTranscoding({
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
  }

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

  async function _runWorkbookFailure(options: {
    error: Error;
    isShownByCaller?: boolean;
  }): Promise<void> {
    const file = new File(["workbook"], "cases.xlsx");
    const owner = await LocalDatasetSourceCache.putParsingDataset({
      datasetId,
      workspaceId,
      userId,
      file,
      sourceFileType: "xlsx",
      parseOptions: { type: "xlsx", sheet: "Todas" },
    });
    mocks.loadPrepared.mockRejectedValueOnce(options.error);
    await expect(
      runBackgroundParquetTranscoding({
        datasetId,
        workspaceId,
        userId,
        isShownByCaller: options.isShownByCaller,
        source: {
          kind: "xlsx",
          owner,
          file,
          options: { type: "xlsx", sheet: "Todas" },
          prepared: {
            sheets: ["Todas"],
            defaultSheet: "Todas",
            columns: [],
            previewRows: [],
            rowCount: 1,
            parquetData: new Blob(["parquet"]),
          },
        },
      }),
    ).rejects.toThrow();
  }

  it("persists failed status without showing a toast when a workbook job aborts", async () => {
    await _runWorkbookFailure({
      error: new DOMException("Aborted", "AbortError"),
    });

    expect((await db.LocalDataset.get(datasetId))?.parseStatus).toBe("failed");
    expect(mocks.notifyError).not.toHaveBeenCalled();
  });

  it("persists failed status without showing a toast when the caller shows workbook errors", async () => {
    await _runWorkbookFailure({
      error: new Error("COPY failed"),
      isShownByCaller: true,
    });

    expect((await db.LocalDataset.get(datasetId))?.parseStatus).toBe("failed");
    expect(mocks.notifyError).not.toHaveBeenCalled();
  });

  it("shows a workbook error toast once when the caller does not show errors", async () => {
    await _runWorkbookFailure({
      error: new Error("COPY failed"),
    });

    expect((await db.LocalDataset.get(datasetId))?.parseStatus).toBe("failed");
    expect(mocks.notifyError).toHaveBeenCalledTimes(1);
  });
  it("reconciles typed workbook columns by original name while preserving legacy saved choices", async () => {
    const makeColumn = (
      overrides: Partial<DatasetColumn.T>,
    ): DatasetColumn.T => {
      return Model.make("DatasetColumn", {
        id: "cases-id" as DatasetColumn.Id,
        datasetId,
        workspaceId,
        createdAt: "2026-01-01T00:00:00.000Z",
        updatedAt: "2026-01-01T00:00:00.000Z",
        name: "Count",
        originalName: "cases",
        originalDataType: "VARCHAR",
        detectedDataType: "VARCHAR",
        dataType: "varchar",
        description: "Saved count",
        columnIdx: 0,
        dictionaryBindingId: undefined,
        ...overrides,
      });
    };
    const cases = makeColumn({});
    const copy = makeColumn({
      id: "copy-id" as DatasetColumn.Id,
      name: "Count_original",
      dictionaryBindingId: "binding" as DictionaryBinding.Id,
    });
    const rate = makeColumn({
      id: "rate-id" as DatasetColumn.Id,
      name: "rate",
      originalName: "rate",
      detectedDataType: "DOUBLE",
      dataType: "bigint",
    });
    const missing = makeColumn({
      id: "missing-id" as DatasetColumn.Id,
      name: "missing",
      originalName: "missing",
    });
    const columns = [cases, copy, rate, missing];
    const pendingUpdate = Promise.withResolvers<void>();
    mocks.updateColumn.mockReturnValueOnce(pendingUpdate.promise);
    const persisted = structuredClone(columns);
    mocks.getDataset.mockResolvedValue({ id: datasetId });
    mocks.getColumns.mockResolvedValue(columns);
    mocks.loadPrepared.mockResolvedValue({
      parquetData: new Blob(["parquet"]),
      columns: [
        { column_name: "rate", column_type: "DOUBLE" },
        { column_name: "cases", column_type: "BIGINT" },
      ],
    });
    const file = new File(["workbook"], "legacy.xlsx");
    const owner = await LocalDatasetSourceCache.putParsingDataset({
      datasetId,
      workspaceId,
      userId,
      file,
      sourceFileType: "xlsx",
      parseOptions: { type: "xlsx", sheet: "Todas" },
    });
    const job = runBackgroundParquetTranscoding({
      datasetId,
      workspaceId,
      userId,
      source: {
        kind: "xlsx",
        owner,
        file,
        options: { type: "xlsx", sheet: "Todas" },
        savedColumns: columns,
        prepared: {
          sheets: ["Todas"],
          defaultSheet: "Todas",
          columns: [],
          previewRows: [],
          rowCount: 1,
          parquetData: new Blob(["parquet"]),
        },
      },
    });
    await vi.waitFor(() => {
      return expect(mocks.updateColumn).toHaveBeenCalled();
    });
    expect((await db.LocalDataset.get(datasetId))?.parseStatus).toBe("parsing");
    expect(mocks.loadParquet).toHaveBeenCalledWith(
      expect.objectContaining({
        columnReplacements: expect.objectContaining({
          cases: expect.objectContaining({
            dataType: "VARCHAR",
            alias: "Count",
          }),
          rate: expect.objectContaining({ dataType: "BIGINT" }),
        }),
      }),
    );
    pendingUpdate.reject(new Error("metadata update failed"));
    await job;
    expect((await db.LocalDataset.get(datasetId))?.parseStatus).toBe("ready");
    expect((await db.LocalDataset.get(datasetId))?.xlsxPhysicalColumns).toEqual(
      [
        { column_name: "rate", column_type: "DOUBLE" },
        { column_name: "cases", column_type: "BIGINT" },
      ],
    );
    expect(mocks.updateColumn.mock.calls).toEqual([
      [{ id: cases.id, data: { detectedDataType: "BIGINT" } }],
    ]);
    expect(columns).toEqual(persisted);
    const refreshed = columns.map((column) => {
      return column.id === cases.id
        ? { ...column, detectedDataType: "BIGINT" as const }
        : column;
    });
    expect(getColumnReplacementsFromColumns({ columns: refreshed })).toEqual([
      { originalName: "cases", alias: "Count", dataType: "VARCHAR" },
      { originalName: "rate", alias: undefined, dataType: "BIGINT" },
    ]);
  });
});
