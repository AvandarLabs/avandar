import "fake-indexeddb/auto";
import { Model } from "@avandar/models";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import {
  getReconcilableColumnsByOriginalName,
  makeTranscodeCompletionUpdateFromParquet,
  runBackgroundParquetTranscoding,
} from "@/clients/datasets/LocalDatasetClient/runBackgroundParquetTranscoding";
import {
  AvaDexieVersionManager,
  CURRENT_AVA_DEXIE_VERSION,
} from "@/db/dexie/dexieVersions/dexieVersions";
import type { DictionaryBinding } from "$/models/dataDictionaries/DictionaryBinding/DictionaryBinding";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { DatasetGeocodingBinding } from "$/models/datasets/DatasetGeocodingBinding/DatasetGeocodingBinding";
import type { User } from "$/models/User/User";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { LocalDataset } from "@/models/LocalDataset/LocalDataset.types";

const mocks = vi.hoisted(() => {
  return {
    loadCsv: vi.fn(),
    notifySuccess: vi.fn(),
    notifyWarning: vi.fn(),
    notifyError: vi.fn(),
    getDatasetOne: vi.fn(),
    getColumnsAll: vi.fn(),
    updateColumn: vi.fn(),
    getBindingByDatasetId: vi.fn(),
  };
});

vi.mock("@/clients/DuckDbClient/DuckDbClient", () => {
  return { DuckDbClient: { loadCsv: mocks.loadCsv } };
});
vi.mock("@/utils/notifications/notify", () => {
  const { notifySuccess, notifyWarning, notifyError } = mocks;
  return { notifySuccess, notifyWarning, notifyError };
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
  return { DatasetClient: { getOne: mocks.getDatasetOne } };
});
vi.mock("@/clients/datasets/DatasetColumnClient", () => {
  const { getColumnsAll: getAll, updateColumn: update } = mocks;
  return { DatasetColumnClient: { getAll, update } };
});
vi.mock(
  "@/clients/datasets/DatasetGeocodingBindingClient/DatasetGeocodingBindingClient",
  () => {
    const getByDatasetId = mocks.getBindingByDatasetId;
    return { DatasetGeocodingBindingClient: { getByDatasetId } };
  },
);

const db = AvaDexieVersionManager.getVersion(CURRENT_AVA_DEXIE_VERSION);

const DATASET_ID = "77777777-7777-4777-8777-777777777777" as Dataset.Id;
const WORKSPACE_ID = "22222222-2222-4222-8222-222222222222" as Workspace.Id;
const USER_ID = "33333333-3333-4333-8333-333333333333" as User.Id;
const DICT_ID = "55555555-5555-4555-8555-555555555555" as DictionaryBinding.Id;
const LOC_ID =
  "66666666-6666-4666-8666-666666666666" as DatasetGeocodingBinding.Id;
const COL_ID = {
  id: "11111111-1111-4111-8111-111111111111" as DatasetColumn.Id,
  realLat: "11111111-1111-4111-8111-111111111112" as DatasetColumn.Id,
  keptCopy: "11111111-1111-4111-8111-111111111113" as DatasetColumn.Id,
  boundLat: "11111111-1111-4111-8111-111111111114" as DatasetColumn.Id,
  boundLng: "11111111-1111-4111-8111-111111111115" as DatasetColumn.Id,
  boundMatch: "11111111-1111-4111-8111-111111111116" as DatasetColumn.Id,
};

function _makeColumn(
  options: Readonly<{
    id?: DatasetColumn.Id;
    name: string;
    originalName?: string;
    dictionaryBindingId?: DictionaryBinding.Id;
  }>,
): DatasetColumn.T {
  return Model.make("DatasetColumn", {
    id: options.id ?? (`${options.name}-id` as DatasetColumn.Id),
    datasetId: DATASET_ID,
    workspaceId: WORKSPACE_ID,
    createdAt: "2026-11-13T00:00:00.000Z",
    updatedAt: "2026-11-13T00:00:00.000Z",
    name: options.name,
    originalName: options.originalName ?? options.name,
    originalDataType: "VARCHAR",
    detectedDataType: "VARCHAR",
    dataType: "varchar",
    description: undefined,
    columnIdx: 0,
    dictionaryBindingId: options.dictionaryBindingId,
  });
}

function _makeLocationBinding(): DatasetGeocodingBinding.T {
  return Model.make("DatasetGeocodingBinding", {
    id: LOC_ID,
    datasetId: DATASET_ID,
    workspaceId: WORKSPACE_ID,
    addressColumnIds: [COL_ID.id],
    latitudeColumnId: COL_ID.boundLat,
    longitudeColumnId: COL_ID.boundLng,
    matchColumnId: COL_ID.boundMatch,
    countryCode: "us",
    language: "en",
    consentedAt: "2026-11-13T00:00:00.000Z",
    consentedBy: USER_ID,
    createdAt: "2026-11-13T00:00:00.000Z",
    updatedAt: "2026-11-13T00:00:00.000Z",
  });
}

function _makeLocatedFixture(
  boundLatOriginalName = "location_latitude_2",
): Readonly<{
  idCol: DatasetColumn.T;
  realLat: DatasetColumn.T;
  columns: readonly DatasetColumn.T[];
}> {
  const idCol = _makeColumn({ id: COL_ID.id, name: "id" });
  const realLat = _makeColumn({ id: COL_ID.realLat, name: "latitude" });
  const columns = [
    idCol,
    realLat,
    _makeColumn({
      id: COL_ID.keptCopy,
      name: "latitude_original",
      originalName: "latitude",
      dictionaryBindingId: DICT_ID,
    }),
    _makeColumn({
      id: COL_ID.boundLat,
      name: "location_latitude_2",
      originalName: boundLatOriginalName,
    }),
    _makeColumn({
      id: COL_ID.boundLng,
      name: "renamed_lng",
      originalName: "longitude",
    }),
    _makeColumn({ id: COL_ID.boundMatch, name: "location_match" }),
  ];
  return { idCol, realLat, columns };
}

async function _seedParsingRow(
  overrides?: Partial<LocalDataset>,
): Promise<void> {
  await db.LocalDataset.put({
    datasetId: DATASET_ID,
    workspaceId: WORKSPACE_ID,
    userId: USER_ID,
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
    ...overrides,
  });
}

async function _runCsvTranscode(displayName?: string): Promise<void> {
  await runBackgroundParquetTranscoding({
    datasetId: DATASET_ID,
    workspaceId: WORKSPACE_ID,
    userId: USER_ID,
    displayName,
    source: {
      kind: "csv",
      file: new File(["a,b\n1,2\n"], "mz-adm1.csv"),
      options: { type: "csv" },
    },
  });
}

beforeEach(async () => {
  await db.open();
  await db.LocalDataset.clear();
  Object.values(mocks).forEach((mockFn) => {
    mockFn.mockReset();
  });
  mocks.getDatasetOne.mockResolvedValue(undefined);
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
    // Dexie treats an explicit `undefined` as a key deletion, so
    // `not.toHaveProperty` is required to prove pinned bytes survive.
    expect(update).not.toHaveProperty("sourceBytes");
    expect(update).not.toHaveProperty("lastSourceAccessedAt");
  });

  it("preserves pinned sourceBytes through a real Dexie update", async () => {
    // fake-indexeddb does not round-trip Blob bytes under jsdom, so assert
    // the key stays defined alongside the recorded `sourceFileSize`.
    const sourceBytes = new Blob([new Uint8Array(64)]);
    await _seedParsingRow({
      sourceBytes,
      sourceFileName: "contract.pdf",
      sourceFileType: "pdf",
      sourceFileSize: sourceBytes.size,
      lastSourceAccessedAt: 1_700_000_000_000,
      isSourcePinned: true,
    });
    const update = makeTranscodeCompletionUpdateFromParquet({
      parquetData: new Blob(["parquet-bytes"]),
      isSourcePinned: true,
    });
    await db.LocalDataset.update(DATASET_ID, update);
    const row = await db.LocalDataset.get(DATASET_ID);
    expect(row?.parseStatus).toBe("ready");
    expect(row?.parquetData).toBeDefined();
    expect(row).toHaveProperty("sourceBytes");
    expect(row?.sourceBytes).toBeDefined();
    expect(row?.sourceFileSize).toBe(64);
  });
});

describe("getReconcilableColumnsByOriginalName", () => {
  it("keeps the converted column, not its keep-original copy", () => {
    const gender = _makeColumn({ name: "GENDER" });
    const copy = _makeColumn({
      name: "GENDER_original",
      originalName: "GENDER",
      dictionaryBindingId: DICT_ID,
    });
    const byName = getReconcilableColumnsByOriginalName({
      columns: [gender, copy],
      binding: null,
    });
    expect(byName.get("GENDER")).toBe(gender);
    expect(byName.size).toBe(1);
  });

  it.each(["location_latitude_2", "latitude"])(
    "keeps physical columns and skips kept copies and bound outputs (%s)",
    (boundLatOriginalName) => {
      const { idCol, realLat, columns } =
        _makeLocatedFixture(boundLatOriginalName);
      const byName = getReconcilableColumnsByOriginalName({
        columns,
        binding: _makeLocationBinding(),
      });
      expect([...byName.keys()]).toEqual(["id", "latitude"]);
      expect(byName.get("id")).toBe(idCol);
      expect(byName.get("latitude")).toBe(realLat);
    },
  );
});

describe("runBackgroundParquetTranscoding toasts", () => {
  beforeEach(async () => {
    mocks.loadCsv.mockResolvedValue({
      parquetData: new Blob(["parquet"]),
      columns: [],
    });
    await _seedParsingRow();
  });

  it("names the dataset when a display name is given", async () => {
    await _runCsvTranscode("Mozambique provinces");
    expect(mocks.notifySuccess).toHaveBeenCalledWith(
      expect.objectContaining({
        message:
          '"Mozambique provinces" finished processing and is ready to use.',
      }),
    );
  });

  it("names the file when no display name is given", async () => {
    await _runCsvTranscode(undefined);
    expect(mocks.notifySuccess).toHaveBeenCalledWith(
      expect.objectContaining({
        message: '"mz-adm1.csv" finished processing and is ready to use.',
      }),
    );
  });

  it("keeps the raw parse error out of the translated message", async () => {
    mocks.loadCsv.mockRejectedValue(new Error("Invalid Input Error: row 4"));
    await expect(_runCsvTranscode("Mozambique provinces")).rejects.toThrow(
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

    const firstRun = _runCsvTranscode("Large CSV");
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

    const secondRun = _runCsvTranscode("Broken CSV");
    expect(UploadsInProgress.hasAny()).toBe(true);
    await vi.waitFor(() => {
      expect(mocks.loadCsv).toHaveBeenCalledTimes(2);
    });
    failLoad(new Error("parse error"));
    await expect(secondRun).rejects.toThrow("parse error");
    expect(UploadsInProgress.hasAny()).toBe(false);
  });
});

describe("runBackgroundParquetTranscoding reconciliation", () => {
  const bindingArgs = { datasetId: DATASET_ID };
  const expectedPhysicalUpdates = [
    [{ id: COL_ID.id, data: { detectedDataType: "BIGINT" } }],
    [{ id: COL_ID.realLat, data: { detectedDataType: "DOUBLE" } }],
  ];

  beforeEach(async () => {
    await _seedParsingRow();
    const { idCol, realLat } = _makeLocatedFixture();
    mocks.getDatasetOne.mockResolvedValue({ id: DATASET_ID });
    mocks.getColumnsAll.mockResolvedValue([idCol, realLat]);
    mocks.updateColumn.mockResolvedValue(undefined);
    mocks.loadCsv.mockResolvedValue({
      parquetData: new Blob(["parquet"]),
      columns: [
        { column_name: "id", column_type: "BIGINT" },
        { column_name: "latitude", column_type: "DOUBLE" },
        { column_name: "longitude", column_type: "DOUBLE" },
        { column_name: "location_match", column_type: "BIGINT" },
      ],
    });
  });

  it("skips bound outputs and avoids physical column shadowing", async () => {
    const { columns } = _makeLocatedFixture("latitude");
    mocks.getColumnsAll.mockResolvedValue(columns);
    mocks.getBindingByDatasetId.mockResolvedValue(_makeLocationBinding());
    await _runCsvTranscode("Field sites");
    expect(mocks.updateColumn.mock.calls).toEqual(expectedPhysicalUpdates);
    expect(mocks.getBindingByDatasetId).toHaveBeenCalledWith(bindingArgs);
    expect(mocks.notifyWarning).toHaveBeenCalledTimes(1);
    expect(mocks.notifySuccess).toHaveBeenCalledTimes(1);
  });

  it("reconciles physical columns when settings are absent", async () => {
    mocks.getBindingByDatasetId.mockResolvedValue(undefined);
    await _runCsvTranscode("Field sites");
    expect(mocks.getBindingByDatasetId).toHaveBeenCalledWith(bindingArgs);
    expect(mocks.updateColumn.mock.calls).toEqual(expectedPhysicalUpdates);
    expect(mocks.notifyWarning).toHaveBeenCalledTimes(1);
  });

  it("skips reconciliation when settings cannot be verified", async () => {
    mocks.getBindingByDatasetId.mockRejectedValue(new Error("settings failed"));
    await _runCsvTranscode("Field sites");
    expect(mocks.updateColumn).not.toHaveBeenCalled();
    expect(mocks.notifyWarning).not.toHaveBeenCalled();
    expect(mocks.getBindingByDatasetId).toHaveBeenCalledWith(bindingArgs);
    expect(mocks.notifySuccess).toHaveBeenCalledTimes(1);
    expect((await db.LocalDataset.get(DATASET_ID))?.parseStatus).toBe("ready");
  });
});
