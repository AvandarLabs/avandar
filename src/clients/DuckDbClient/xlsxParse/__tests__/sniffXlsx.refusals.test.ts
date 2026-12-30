import { beforeEach, describe, expect, it, vi } from "vitest";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { sniffXlsx } from "../sniffXlsx";
import {
  makeNumberCell as num,
  makeRow,
  makeTextCell as text,
  makeWorkbookFile,
} from "./makeWorkbookFile";
import type { SniffXlsxOptions } from "../sniffXlsx";
import type { DuckDbClientOperations } from "@/clients/DuckDbClient/duckDbClientOperations";
import type { ILogger } from "@avandar/logger";
import type * as duckdb from "@duckdb/duckdb-wasm";

const FILE = makeWorkbookFile({
  sheets: { Data: makeRow(text("a")) + makeRow(num(1)) },
});

const closeConnection = vi.fn<DuckDbClientOperations["closeConnection"]>();
const connect = vi.fn<DuckDbClientOperations["connect"]>();
const ensureExcel = vi.fn<DuckDbClientOperations["ensureExcel"]>();
const getDb = vi.fn<DuckDbClientOperations["getDb"]>();
const recoverDb = vi.fn<DuckDbClientOperations["recoverDb"]>();
const runRawQuery = vi.fn<DuckDbClientOperations["runRawQuery"]>();

function _sniff(options: Partial<SniffXlsxOptions>) {
  return sniffXlsx({
    client: createPartialDoubleForTest<DuckDbClientOperations>({
      closeConnection,
      connect,
      ensureExcel,
      getDb,
      logger: createPartialDoubleForTest<ILogger>({
        error: vi.fn(),
        log: vi.fn(),
        warn: vi.fn(),
      }),
      recoverDb,
      runRawQuery,
    }),
    file: FILE,
    maxPreviewRows: 200,
    ...options,
  });
}

beforeEach(() => {
  closeConnection.mockReset().mockResolvedValue(undefined);
  connect.mockReset().mockResolvedValue(
    createPartialDoubleForTest<duckdb.AsyncDuckDBConnection>({
      query: vi.fn().mockResolvedValue(undefined),
    }),
  );
  ensureExcel.mockReset().mockResolvedValue(true);
  getDb.mockReset().mockResolvedValue(
    createPartialDoubleForTest<duckdb.AsyncDuckDB>({
      dropFile: vi.fn().mockResolvedValue(undefined),
      registerFileBuffer: vi.fn().mockResolvedValue(undefined),
    }),
  );
  recoverDb.mockReset().mockResolvedValue(false);
  runRawQuery.mockReset();
});

describe("sniffXlsx refusals", () => {
  it.each([
    ["an .xls file", { file: new File(["x"], "cases.XLS") }, "legacy-xls"],
    [
      "another extension",
      { file: new File(["x"], "cases.ods") },
      "not-a-workbook",
    ],
    [
      "a renamed file",
      { file: new File(["a,b"], "cases.xlsx") },
      "not-a-workbook",
    ],
    ["a missing tab", { sheet: "East" }, "sheet-missing"],
  ])("refuses %s before it starts a query", async (_, options, code) => {
    await expect(_sniff(options)).rejects.toMatchObject({ code });
    expect(connect).not.toHaveBeenCalled();
  });

  it("refuses a file over 200 MiB without reading it", async () => {
    const file = new File(["x"], "cases.xlsx");
    Object.defineProperty(file, "size", { value: 200 * 1024 * 1024 + 1 });
    const read = vi.spyOn(file, "arrayBuffer");
    await expect(_sniff({ file })).rejects.toMatchObject({
      code: "file-too-large",
    });
    expect(read).not.toHaveBeenCalled();
  });

  it("says the reader is unavailable when the excel extension cannot load", async () => {
    ensureExcel.mockResolvedValue(false);
    await expect(_sniff({})).rejects.toMatchObject({
      code: "reader-unavailable",
    });
    expect(connect).not.toHaveBeenCalled();
  });

  it("starts no query for a workbook cancelled before it is converted", async () => {
    await expect(_sniff({ signal: AbortSignal.abort() })).rejects.toMatchObject(
      { name: "AbortError" },
    );
    expect(connect).not.toHaveBeenCalled();
  });

  it("stops with AbortError when cancelled while reading the file bytes", async () => {
    const controller = new AbortController();
    const file = new File(["not-a-zip"], "cases.xlsx");
    const arrayBuffer = file.arrayBuffer.bind(file);
    vi.spyOn(file, "arrayBuffer").mockImplementation(async () => {
      const buffer = await arrayBuffer();
      controller.abort();
      return buffer;
    });
    await expect(
      _sniff({ file, signal: controller.signal }),
    ).rejects.toMatchObject({ name: "AbortError" });
    expect(ensureExcel).not.toHaveBeenCalled();
    expect(connect).not.toHaveBeenCalled();
  });

  it("stops with AbortError when cancelled while loading the excel extension", async () => {
    const controller = new AbortController();
    ensureExcel.mockImplementation(async () => {
      controller.abort();
      return false;
    });
    await expect(_sniff({ signal: controller.signal })).rejects.toMatchObject({
      name: "AbortError",
    });
    expect(connect).not.toHaveBeenCalled();
  });

  it("lists the tabs of a workbook without data rows, without a query", async () => {
    const headerOnly = makeRow(text("cases"));
    const results = await Promise.all([
      _sniff({ file: makeWorkbookFile({ sheets: { Data: "" } }) }),
      _sniff({ file: makeWorkbookFile({ sheets: { Data: headerOnly } }) }),
      _sniff({ rowsToSkip: 9 }),
    ]);
    expect(results).toEqual(
      Array.from({ length: 3 }, () => {
        return {
          sheets: ["Data"],
          defaultSheet: "Data",
          columns: [],
          previewRows: [],
          rowCount: 0,
          parquetData: undefined,
        };
      }),
    );
    expect(results[0]!.columns).not.toBe(results[1]!.columns);
    expect(results[0]!.previewRows).not.toBe(results[1]!.previewRows);
    expect(connect).not.toHaveBeenCalled();
  });

  it("maps DuckDB invalidation errors to not-a-workbook when recoverDb resets the engine", async () => {
    const internalError = new Error("INTERNAL Error: out of bounds");
    runRawQuery.mockRejectedValueOnce(internalError);
    recoverDb.mockResolvedValueOnce(true);

    await expect(_sniff({})).rejects.toMatchObject({
      code: "not-a-workbook",
      cause: internalError,
    });
    expect(recoverDb).toHaveBeenCalledOnce();
  });

  it("rethrows the original DuckDB error when recoverDb finds the engine healthy", async () => {
    const conversionError = new Error("Conversion Error: bad cast");
    runRawQuery.mockRejectedValueOnce(conversionError);
    recoverDb.mockResolvedValueOnce(false);

    await expect(_sniff({})).rejects.toBe(conversionError);
    expect(recoverDb).toHaveBeenCalledOnce();
  });

  it("still runs recoverDb when a failing conversion is cancelled, then rejects with AbortError", async () => {
    const controller = new AbortController();
    runRawQuery.mockImplementationOnce(async () => {
      controller.abort();
      throw new DOMException("Aborted", "AbortError");
    });
    recoverDb.mockResolvedValueOnce(true);

    await expect(_sniff({ signal: controller.signal })).rejects.toMatchObject({
      name: "AbortError",
    });
    expect(recoverDb).toHaveBeenCalledOnce();
  });
});
