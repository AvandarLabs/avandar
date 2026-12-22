import { describe, expect, it, vi } from "vitest";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { sniffXlsxFile } from "@/clients/datasets/sniffXlsxFile/sniffXlsxFile";
import { TRUSTED_INTERNAL_SQL } from "@/clients/DuckDbClient/duckDbClientOperations";
import { DuckDbXlsxLoad } from "@/clients/DuckDbClient/DuckDbXlsxLoad";
import type { DatasetDuckDbLease } from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";
import type { DuckDbClientOperations } from "@/clients/DuckDbClient/duckDbClientOperations";
import type { PreparedXlsx } from "@/workers/xlsxSniff/prepareXlsx/prepareXlsx";

vi.mock("@/clients/datasets/sniffXlsxFile/sniffXlsxFile", () => {
  return { sniffXlsxFile: vi.fn() };
});

const PREPARED: PreparedXlsx = {
  sheets: ["Data"],
  defaultSheet: "Data",
  columns: [
    {
      column_name: "cases",
      column_type: "BIGINT",
      default: null,
      extra: null,
      key: null,
      null: "YES",
    },
  ],
  previewRows: [{ cases: 1 }],
  rowCount: 1,
  csvFile: new File(['"1"\n'], "prepared.csv"),
};

function _setup() {
  const connection = {};
  const registerFileHandle = vi.fn();
  const copyFileToBuffer = vi.fn(async () => {
    return new Uint8Array([1]);
  });
  const dropFile = vi.fn();
  const runRawQuery = vi.fn(async () => {
    return { data: [] };
  });
  const loadParquet = vi.fn(async () => {
    return {
      columns: PREPARED.columns,
      numRows: 1,
    };
  });
  const closeConnection = vi.fn();
  const dropTableViewAndFile = vi.fn();
  const client = createPartialDoubleForTest<DuckDbClientOperations>({
    connect: vi.fn(async () => {
      return connection;
    }),
    closeConnection,
    dropTableViewAndFile,
    getDb: vi.fn(async () => {
      return { registerFileHandle, copyFileToBuffer, dropFile };
    }),
    runRawQuery,
    loadParquet,
    logger: { log: vi.fn() },
  });
  vi.mocked(sniffXlsxFile).mockResolvedValue({ type: "result", ...PREPARED });
  return {
    client,
    connection,
    registerFileHandle,
    copyFileToBuffer,
    dropFile,
    runRawQuery,
    loadParquet,
    closeConnection,
    dropTableViewAndFile,
  };
}

const LEASE = {} as DatasetDuckDbLease;
const FILE = new File(["source"], "source.xlsx");

describe("DuckDbClient XLSX loading", () => {
  it("loads prepared bytes once under the existing lease", async () => {
    const setup = _setup();
    const result = await DuckDbXlsxLoad.loadXlsxIntoDuckDb({
      client: setup.client,
      tableName: "dataset",
      file: FILE,
      datasetDuckDbLease: LEASE,
    });
    expect(sniffXlsxFile).toHaveBeenCalledWith(
      expect.objectContaining({ file: FILE, maxPreviewRows: 0 }),
    );
    expect(setup.registerFileHandle).toHaveBeenCalledWith(
      expect.any(String),
      PREPARED.csvFile,
      expect.any(Number),
      true,
    );
    expect(setup.runRawQuery).toHaveBeenCalledWith(
      expect.stringContaining("read_csv"),
      expect.objectContaining({
        [TRUSTED_INTERNAL_SQL]: true,
        datasetDuckDbLease: LEASE,
      }),
    );
    expect(result.columns).toEqual(PREPARED.columns);
    expect(result.numRows).toBe(1);
    expect(setup.dropFile).toHaveBeenCalledTimes(2);
    expect(setup.closeConnection).toHaveBeenCalledWith(setup.connection);
    expect(setup.copyFileToBuffer).toHaveBeenCalledTimes(1);
  });

  it("loads the prepared workbook directly without another worker request", async () => {
    const setup = _setup();
    vi.mocked(sniffXlsxFile).mockClear();
    const result = await DuckDbXlsxLoad.loadPreparedXlsxIntoDuckDb({
      client: setup.client,
      tableName: "dataset",
      prepared: PREPARED,
      datasetDuckDbLease: LEASE,
    });
    expect(sniffXlsxFile).not.toHaveBeenCalled();
    expect(result.columns).toEqual(PREPARED.columns);
    expect(result.numRows).toBe(1);
  });

  it.each(["name", "type", "order"] as const)(
    "discards a reload with the wrong column %s",
    async (mismatch) => {
      const setup = _setup();
      const second = {
        ...PREPARED.columns[0]!,
        column_name: "rate",
        column_type: "DOUBLE" as const,
      };
      const prepared = { ...PREPARED, columns: [...PREPARED.columns, second] };
      const changed =
        mismatch === "order"
          ? [second, PREPARED.columns[0]!]
          : [
              {
                ...PREPARED.columns[0]!,
                ...(mismatch === "name"
                  ? { column_name: "other" }
                  : { column_type: "VARCHAR" as const }),
              },
              second,
            ];
      setup.loadParquet.mockResolvedValue({
        columns: changed,
        numRows: prepared.rowCount,
      });
      await expect(
        DuckDbXlsxLoad.loadPreparedXlsxIntoDuckDb({
          client: setup.client,
          tableName: "dataset",
          prepared,
          datasetDuckDbLease: LEASE,
        }),
      ).rejects.toThrow();
      expect(setup.dropTableViewAndFile).toHaveBeenCalledWith({
        tableOrViewName: "dataset",
        datasetDuckDbLease: LEASE,
      });
      expect(setup.dropFile).toHaveBeenCalledTimes(2);
    },
  );

  it("sniffs a File built from raw bytes and registers the prepared CSV", async () => {
    const setup = _setup();
    await DuckDbXlsxLoad.loadXlsxIntoDuckDb({
      client: setup.client,
      tableName: "dataset",
      fileBytes: new Uint8Array([1, 2, 3]),
      sheet: "Data",
      datasetDuckDbLease: LEASE,
    });
    expect(sniffXlsxFile).toHaveBeenCalledWith(
      expect.objectContaining({
        file: expect.any(File),
        sheet: "Data",
        maxPreviewRows: 0,
      }),
    );
    expect(setup.registerFileHandle).toHaveBeenCalledWith(
      expect.any(String),
      PREPARED.csvFile,
      expect.any(Number),
      true,
    );
  });

  it("rejects a mismatched reload and drops the incomplete view", async () => {
    const setup = _setup();
    setup.loadParquet.mockResolvedValue({
      columns: PREPARED.columns,
      numRows: 0,
    });
    await expect(
      DuckDbXlsxLoad.loadXlsxIntoDuckDb({
        client: setup.client,
        tableName: "dataset",
        file: FILE,
        datasetDuckDbLease: LEASE,
      }),
    ).rejects.toThrow();
    expect(setup.dropTableViewAndFile).toHaveBeenCalledWith({
      tableOrViewName: "dataset",
      datasetDuckDbLease: LEASE,
    });
    expect(setup.dropFile).toHaveBeenCalledTimes(2);
    expect(setup.closeConnection).toHaveBeenCalledWith(setup.connection);
  });

  it.each(["registerFileHandle", "runRawQuery", "copyFileToBuffer"] as const)(
    "cleans both staging paths when %s fails",
    async (point) => {
      const setup = _setup();
      setup[point].mockRejectedValue(new Error("copy failed"));
      await expect(
        DuckDbXlsxLoad.loadXlsxIntoDuckDb({
          client: setup.client,
          tableName: "dataset",
          file: FILE,
          datasetDuckDbLease: LEASE,
        }),
      ).rejects.toThrow("copy failed");
      expect(setup.dropFile).toHaveBeenCalledTimes(2);
      expect(setup.closeConnection).toHaveBeenCalledWith(setup.connection);
      expect(setup.loadParquet).not.toHaveBeenCalled();
    },
  );
});
