import { readFile } from "node:fs/promises";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { LATE_PROSE } from "../../../../../tests/data/google-sheet-late-prose/makeTestXlsxData";
import { startDuckDbWasm } from "../../../../../tests/integration/queries/startDuckDbWasm";
import { sniffXlsx } from "../sniffXlsx";
import {
  makeNumberCell as num,
  makeRow,
  makeTextCell as text,
  makeWorkbookFile,
} from "./makeWorkbookFile";
import type { DuckDbWasm } from "../../../../../tests/integration/queries/startDuckDbWasm";
import type { SniffXlsxOptions } from "../sniffXlsx";

let wasm: DuckDbWasm;
beforeAll(async () => {
  wasm = await startDuckDbWasm();
}, 60_000);

function _sniff(
  options: Pick<SniffXlsxOptions, "file"> & Partial<SniffXlsxOptions>,
) {
  return sniffXlsx({ client: wasm.client, maxPreviewRows: 200, ...options });
}

function _sheet(rows: string): File {
  return makeWorkbookFile({ sheets: { Data: rows } });
}

async function _readTestFile(path: string): Promise<File> {
  return new File([Uint8Array.from(await readFile(path))], "workbook.xlsx");
}

let storedParquetCount = 0;

/** Reads the stored Parquet back, as a saved dataset would. */
async function _queryParquet({
  parquet,
  select,
}: {
  parquet: Blob | undefined;
  select: string;
}) {
  const path = `stored_parquet_${++storedParquetCount}.parquet`;
  const db = await wasm.client.getDb();
  await db.registerFileBuffer(
    path,
    new Uint8Array(await parquet!.arrayBuffer()),
  );
  try {
    return wasm.query(`SELECT ${select} FROM read_parquet('${path}')`);
  } finally {
    await db.dropFile(path);
  }
}

describe("sniffXlsx Parquet", () => {
  it("stores every row and value the preview shows", async () => {
    const payload = `雪😀${"x".repeat(128)}\n" '`;
    const file = makeWorkbookFile({
      sheets: {
        Data:
          makeRow(
            text("$pqFile$"),
            text("payload"),
            text("day"),
            text("note"),
          ) +
          Array.from({ length: 4096 }, (_, i) => {
            return makeRow(
              num(i),
              '<c t="s"><v>0</v></c>',
              num(46027 + (i % 3), 1),
              i === 4000 ? text("review last") : num(i),
            );
          }).join(""),
      },
      formats: ["yyyy-mm-dd"],
      sharedStrings: [payload],
    });
    const result = await _sniff({ file });
    expect(result.previewRows).toHaveLength(200);
    expect(result.rowCount).toBe(4096);
    expect(
      await _queryParquet({
        parquet: result.parquetData,
        select: `count(*)::INT AS n, sum("$pqFile$")::INT AS total, count(DISTINCT payload)::INT AS payloads, first(payload) AS payload, max(day)::VARCHAR AS day, typeof(first(note)) AS type, first(note) AS firstNote, count(*) FILTER (note = 'review last')::INT AS late`,
      }),
    ).toEqual([
      {
        n: 4096,
        total: (4095 * 4096) / 2,
        payloads: 1,
        payload,
        day: "2026-01-07",
        type: "VARCHAR",
        firstNote: "0",
        late: 1,
      },
    ]);
  });

  it("keeps the late prose of a real Google Sheets export", async () => {
    const result = await _sniff({
      file: await _readTestFile(
        "tests/data/google-sheet-late-prose/google-sheet-late-prose.xlsx",
      ),
      sheet: "Series",
    });
    expect(
      await _queryParquet({
        parquet: result.parquetData,
        select:
          "count(*)::INT AS n, first(indicator_value) AS head, last(indicator_value) AS tail",
      }),
    ).toEqual([{ n: 701, head: "0", tail: LATE_PROSE }]);
  });

  it("keeps the types of a real Excel workbook", async () => {
    const result = await _sniff({
      file: await _readTestFile(
        "tests/data/small-california-covid-sample/small-california-covid-sample.xlsx",
      ),
      sheet: "Sheet1",
      maxPreviewRows: 1,
    });
    expect(result.rowCount).toBe(100);
    expect(
      result.columns.map(({ column_name, column_type }) => {
        return [column_name, column_type];
      }),
    ).toEqual([
      ["Province_State", "VARCHAR"],
      ["Admin2", "VARCHAR"],
      ["Lat", "DOUBLE"],
      ["Long_", "DOUBLE"],
      ["date", "BIGINT"],
      ["daily_new_cases", "BIGINT"],
    ]);
    expect(result.previewRows[0]).toMatchObject({
      Lat: 37.64629437,
      daily_new_cases: 31,
      date: 1588291200000,
    });
  });
});

describe("sniffXlsx cleanup", () => {
  const file = _sheet(
    makeRow(text("a")) + makeRow(num(1)) + makeRow(text("b")),
  );

  it("drops every file it registered, whether it succeeds or fails", async () => {
    const register = vi.spyOn(await wasm.client.getDb(), "registerFileBuffer");
    await _sniff({ file });
    await expect(
      _sniff({ file, expectedOriginalNames: ["b"] }),
    ).rejects.toThrow();
    // The workbook and its cell kinds, then the workbook again.
    expect(register).toHaveBeenCalledTimes(3);
    expect(wasm.registeredFiles).toEqual(new Set());
  });

  it("ends a cancelled query before it closes the connection and drops the files", async () => {
    const controller = new AbortController();
    const connection = await wasm.client.connect();
    vi.spyOn(wasm.client, "connect").mockResolvedValueOnce(connection);
    const { send } = connection;
    vi.spyOn(connection, "send").mockImplementation(async (sql) => {
      const reader = await send(sql);
      controller.abort();
      return reader;
    });
    const query = vi.spyOn(connection, "query");
    const close = vi.spyOn(connection, "close");
    const drop = vi.spyOn(await wasm.client.getDb(), "dropFile");
    drop.mockClear();
    await expect(
      _sniff({ file, signal: controller.signal }),
    ).rejects.toMatchObject({ name: "AbortError" });
    // In a browser the engine holds the files until another query runs.
    expect(query).toHaveBeenCalledExactlyOnceWith("SELECT 1");
    expect(close).toHaveBeenCalledAfter(query);
    expect(drop).toHaveBeenCalledAfter(close);
    expect(wasm.registeredFiles).toEqual(new Set());
  });

  it("drops files and rejects with AbortError when cancelled while reading the Parquet buffer", async () => {
    const controller = new AbortController();
    const db = await wasm.client.getDb();
    const { copyFileToBuffer } = db;
    const copySpy = vi
      .spyOn(db, "copyFileToBuffer")
      .mockImplementationOnce(async (path) => {
        const buffer = await copyFileToBuffer(path);
        controller.abort();
        return buffer;
      });
    try {
      await expect(
        _sniff({ file, signal: controller.signal }),
      ).rejects.toMatchObject({ name: "AbortError" });
      expect(wasm.registeredFiles).toEqual(new Set());
    } finally {
      copySpy.mockRestore();
    }
  });
});
