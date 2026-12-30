import { beforeEach, describe, expect, it, vi } from "vitest";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { DuckDbXlsxLoad } from "@/clients/DuckDbClient/DuckDbXlsxLoad";
import { sniffXlsx } from "@/clients/DuckDbClient/xlsxParse/sniffXlsx";
import type { DatasetDuckDbLease } from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";
import type { DuckDbColumnSchema } from "@/clients/DuckDbClient/DuckDbClient.types";
import type { DuckDbClientOperations } from "@/clients/DuckDbClient/duckDbClientOperations";
import type { PreparedXlsx } from "@/clients/DuckDbClient/xlsxParse/sniffXlsx";

vi.mock("@/clients/DuckDbClient/xlsxParse/sniffXlsx", () => {
  return { sniffXlsx: vi.fn() };
});

function _makeColumn({
  column_name,
  column_type,
}: Pick<
  DuckDbColumnSchema,
  "column_name" | "column_type"
>): DuckDbColumnSchema {
  return {
    column_name,
    column_type,
    default: null,
    extra: null,
    key: null,
    null: "YES",
  };
}

const CASES = _makeColumn({ column_name: "cases", column_type: "BIGINT" });
const RATE = _makeColumn({ column_name: "rate", column_type: "DOUBLE" });
const PREPARED: PreparedXlsx = {
  sheets: ["Data"],
  defaultSheet: "Data",
  columns: [CASES, RATE],
  previewRows: [],
  rowCount: 1,
  parquetData: new Blob(["parquet"]),
};
const LEASE = {} as DatasetDuckDbLease;
const FILE = new File(["source"], "source.xlsx");

function _setup() {
  const loadParquet = vi.fn(async () => {
    return { columns: PREPARED.columns, numRows: 1 };
  });
  const dropTableViewAndFile = vi.fn();
  const client = createPartialDoubleForTest<DuckDbClientOperations>({
    dropTableViewAndFile,
    loadParquet,
    logger: { log: vi.fn() },
  });
  const target = { client, tableName: "dataset", datasetDuckDbLease: LEASE };
  return { client, dropTableViewAndFile, loadParquet, target };
}

beforeEach(() => {
  vi.mocked(sniffXlsx).mockReset().mockResolvedValue(PREPARED);
});

describe("DuckDbClient XLSX loading", () => {
  it("loads the prepared Parquet under the existing lease without reading the workbook again", async () => {
    const { loadParquet, target } = _setup();
    const result = await DuckDbXlsxLoad.loadPreparedXlsxIntoDuckDb({
      ...target,
      prepared: PREPARED,
    });
    expect(sniffXlsx).not.toHaveBeenCalled();
    expect(loadParquet).toHaveBeenCalledExactlyOnceWith({
      tableName: "dataset",
      blob: PREPARED.parquetData,
      datasetDuckDbLease: LEASE,
    });
    expect(result).toMatchObject({
      columns: PREPARED.columns,
      numRows: 1,
      parquetData: PREPARED.parquetData,
      sheet: "Data",
    });
  });

  it("converts a workbook that was not prepared first", async () => {
    const { client, target } = _setup();
    const result = await DuckDbXlsxLoad.loadXlsxIntoDuckDb({
      ...target,
      file: FILE,
      sheet: "Data",
      hasHeader: false,
      rowsToSkip: 2,
    });
    expect(sniffXlsx).toHaveBeenCalledExactlyOnceWith({
      client,
      file: FILE,
      sheet: "Data",
      hasHeader: false,
      rowsToSkip: 2,
      maxPreviewRows: 0,
    });
    expect(result.columns).toEqual(PREPARED.columns);
  });

  it("forwards an AbortSignal to sniffXlsx when loading an unprepared workbook", async () => {
    const { client, target } = _setup();
    const controller = new AbortController();
    await DuckDbXlsxLoad.loadXlsxIntoDuckDb({
      ...target,
      file: FILE,
      sheet: "Data",
      signal: controller.signal,
    });
    expect(sniffXlsx).toHaveBeenCalledExactlyOnceWith({
      client,
      file: FILE,
      sheet: "Data",
      hasHeader: undefined,
      rowsToSkip: undefined,
      maxPreviewRows: 0,
      signal: controller.signal,
    });
  });

  it("rejects a worksheet without data rows before it touches the view", async () => {
    const { dropTableViewAndFile, loadParquet, target } = _setup();
    await expect(
      DuckDbXlsxLoad.loadPreparedXlsxIntoDuckDb({
        ...target,
        prepared: { ...PREPARED, rowCount: 0, parquetData: undefined },
      }),
    ).rejects.toMatchObject({ code: "no-data-rows" });
    expect(loadParquet).not.toHaveBeenCalled();
    expect(dropTableViewAndFile).not.toHaveBeenCalled();
  });

  it.each([
    [
      "name",
      {
        columns: [
          _makeColumn({ column_name: "other", column_type: "BIGINT" }),
          RATE,
        ],
        numRows: 1,
      },
    ],
    [
      "type",
      {
        columns: [
          _makeColumn({ column_name: "cases", column_type: "VARCHAR" }),
          RATE,
        ],
        numRows: 1,
      },
    ],
    ["order", { columns: [RATE, CASES], numRows: 1 }],
    ["row count", { columns: PREPARED.columns, numRows: 0 }],
  ])("drops the view when the loaded %s differs", async (_, loaded) => {
    const { dropTableViewAndFile, loadParquet, target } = _setup();
    loadParquet.mockResolvedValue(loaded);
    await expect(
      DuckDbXlsxLoad.loadPreparedXlsxIntoDuckDb({
        ...target,
        prepared: PREPARED,
      }),
    ).rejects.toThrow("did not preserve");
    expect(dropTableViewAndFile).toHaveBeenCalledExactlyOnceWith({
      tableOrViewName: "dataset",
      datasetDuckDbLease: LEASE,
    });
  });

  it("keeps the load failure when dropping the view fails too", async () => {
    const { dropTableViewAndFile, loadParquet, target } = _setup();
    loadParquet.mockRejectedValue(new Error("load failed"));
    dropTableViewAndFile.mockRejectedValue(new Error("drop failed"));
    await expect(
      DuckDbXlsxLoad.loadPreparedXlsxIntoDuckDb({
        ...target,
        prepared: PREPARED,
      }),
    ).rejects.toThrow("load failed");
  });
});
