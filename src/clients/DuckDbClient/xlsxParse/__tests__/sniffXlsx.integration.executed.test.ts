import { readFile } from "node:fs/promises";
import { prop } from "@avandar/utils";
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
  const path = `stored_${++storedParquetCount}.parquet`;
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

describe("sniffXlsx table bounds", () => {
  it("reads a table that starts at C4 and stops at the first blank row", async () => {
    const result = await _sniff({
      file: _sheet(
        '<row r="4"><c r="C4" t="inlineStr"><is><t>cases</t></is></c><c r="D4" t="inlineStr"><is><t>rate</t></is></c></row>' +
          '<row r="5"><c r="C5"><v>1</v></c><c r="D5"><v>2.5</v></c></row>' +
          '<row r="6"><c r="C6"><v>2</v></c></row>' +
          '<row r="7"><c r="C7" s="0"/></row>' +
          '<row r="8"><c r="C8" t="inlineStr"><is><t>footer</t></is></c></row>',
      ),
    });
    expect(result.previewRows).toEqual([
      { cases: 1, rate: 2.5 },
      { cases: 2, rate: null },
    ]);
    expect(result.rowCount).toBe(2);
  });

  it("counts skipped rows from the first row that has cells", async () => {
    const file = _sheet(
      '<row r="2"><c r="A2" s="0"/></row><row r="3"><c r="A3"><v>42</v></c></row><row r="4"><c r="A4"><v>43</v></c></row>',
    );
    const withHeader = await _sniff({ file, rowsToSkip: 1 });
    expect(withHeader.previewRows).toEqual([{ "42": 43 }]);
    const withoutHeader = await _sniff({
      file,
      rowsToSkip: 1,
      hasHeader: false,
    });
    expect(withoutHeader.previewRows).toEqual([{ A: 42 }, { A: 43 }]);
  });

  it("widens resync bounds to worksheet dimension for formatted blank columns without changing new imports", async () => {
    const sheetXml = [
      '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">',
      '<dimension ref="A1:D2"/>',
      "<sheetData>",
      '<row r="1"><c r="A1" t="inlineStr"><is><t>a</t></is></c><c r="B1" t="inlineStr"><is><t>b</t></is></c><c r="C1" s="0"/><c r="D1" s="0"/></row>',
      '<row r="2"><c r="A2"><v>1</v></c><c r="B2"><v>2</v></c><c r="C2" s="0"/><c r="D2" s="0"/></row>',
      "</sheetData>",
      "</worksheet>",
    ].join("");
    const file = makeWorkbookFile({
      sheets: { Data: "" },
      parts: { "xl/worksheets/sheet1.xml": sheetXml },
    });

    const fresh = await _sniff({ file });
    expect(fresh.columns.map(prop("column_name"))).toEqual(["a", "b"]);

    const resync = await _sniff({
      file,
      expectedOriginalNames: ["a", "b", "__EMPTY", "__EMPTY_1"],
    });
    expect(resync.previewRows).toEqual([
      { a: 1, b: 2, __EMPTY: null, __EMPTY_1: null },
    ]);

    await expect(
      _sniff({
        file,
        expectedOriginalNames: ["a", "other", "__EMPTY", "__EMPTY_1"],
      }),
    ).rejects.toMatchObject({ code: "columns-changed" });
  });
});

describe("sniffXlsx column names", () => {
  it("keeps headers, fills blanks, and numbers repeats without collisions", async () => {
    const headers = [
      "10",
      "2",
      "Name",
      "name",
      "Name_2",
      "",
      "a'b\"c",
      "$pqFile$",
    ];
    const result = await _sniff({
      file: _sheet(
        makeRow(
          ...headers.map((header) => {
            return header ? text(header) : "<c/>";
          }),
        ) +
          makeRow(
            ...Array.from({ length: 9 }, (_, i) => {
              return num(i);
            }),
          ),
      ),
    });
    const names = [
      "10",
      "2",
      "Name",
      "name_3",
      "Name_2",
      "column_6",
      "a'b\"c",
      "$pqFile$",
      "column_9",
    ];
    expect(result.columns.map(prop("column_name"))).toEqual(names);
    expect(result.previewRows).toEqual([
      Object.fromEntries(
        names.map((name, index) => {
          return [name, index];
        }),
      ),
    ]);
  });

  it("names columns by their letters when there is no header", async () => {
    const result = await _sniff({
      file: _sheet(
        '<row r="1"><c r="Z1"><v>1</v></c><c r="AA1"><v>2</v></c></row>',
      ),
      hasHeader: false,
    });
    expect(result.previewRows).toEqual([{ Z: 1, AA: 2 }]);
  });

  it("writes date, boolean, and number headers as text", async () => {
    const result = await _sniff({
      file: makeWorkbookFile({
        sheets: {
          Data:
            makeRow(num(46027, 1), '<c t="b"><v>1</v></c>', num("2020.0")) +
            makeRow(num(1), num(2), num(3)),
        },
        formats: ["d/m/yy"],
      }),
    });
    expect(result.columns.map(prop("column_name"))).toEqual([
      "2026-01-05",
      "true",
      "2020",
    ]);
  });

  it("matches a dataset with legacy __EMPTY column names, and refuses names it cannot rebuild", async () => {
    const file = makeWorkbookFile({
      sheets: {
        Data:
          makeRow(text("b"), text("b"), "<c/>", num(46027, 1)) +
          makeRow(num(1), num(2), num(3), num(4)),
      },
      formats: ["d/m/yy"],
    });
    const saved = await _sniff({
      file,
      expectedOriginalNames: ["2026-01-05", "b", "b_1", "__EMPTY"],
    });
    expect(saved.previewRows).toEqual([
      { b: 1, b_1: 2, __EMPTY: 3, "2026-01-05": 4 },
    ]);
    await expect(
      _sniff({
        file,
        expectedOriginalNames: ["5/1/26", "b", "b_1", "__EMPTY"],
      }),
    ).rejects.toMatchObject({ code: "columns-changed" });
  });

  it("matches case-only legacy repeats and rejects case-colliding expected names", async () => {
    const file = _sheet(
      `${makeRow(text("Status"), text("status"))}${makeRow(num(1), num(2))}`,
    );
    const legacy = await _sniff({
      file,
      expectedOriginalNames: ["Status", "status_1"],
    });
    expect(legacy.previewRows).toEqual([{ Status: 1, status_1: 2 }]);
    await expect(
      _sniff({
        file,
        expectedOriginalNames: ["Status", "status"],
      }),
    ).rejects.toMatchObject({ code: "columns-changed" });
  });

  it("masks valueless shared-string headers and all-blank columns as blank", async () => {
    const file = makeWorkbookFile({
      sheets: {
        Data: [
          '<row r="1"><c r="A1" t="inlineStr"><is><t>a</t></is></c><c r="B1" t="s"/><c r="C1" t="inlineStr"><is><t>c</t></is></c></row>',
          '<row r="2"><c r="A2"><v>1</v></c><c r="B2" t="s"/><c r="C2"><v>3</v></c></row>',
        ].join(""),
      },
      sharedStrings: ["SST_ZERO"],
    });
    const result = await _sniff({ file });
    expect(result.columns.map(prop("column_name"))).toEqual([
      "a",
      "column_2",
      "c",
    ]);
    expect(result.previewRows).toEqual([{ a: 1, column_2: null, c: 3 }]);
  });
});

describe("sniffXlsx worksheets", () => {
  it("reads the first tab unless another is chosen", async () => {
    const file = await _readTestFile(
      "tests/data/multi-sheet-regions/multi-sheet-regions.xlsx",
    );
    const first = await _sniff({ file });
    expect(first.sheets).toEqual(["North", "South", "West"]);
    expect(first.defaultSheet).toBe("North");
    expect(first.previewRows).toEqual([{ city: "Northport", cases: 101 }]);
    const south = await _sniff({ file, sheet: "South" });
    expect(south.previewRows).toEqual([
      { city: "Southbank", cases: 202 },
      { city: "Southfield", cases: 203 },
    ]);
    await expect(_sniff({ file, sheet: "East" })).rejects.toMatchObject({
      code: "sheet-missing",
    });
  });

  it.each([
    ["R&amp;D", "R&D"],
    ["O&apos;Brien", "O'Brien"],
    ["&#233;t&#xe9; &quot;24&quot;", 'été "24"'],
  ])("opens a tab named %s", async (xmlName, name) => {
    const result = await _sniff({
      file: makeWorkbookFile({
        sheets: { Other: "", [xmlName]: makeRow(text("a")) + makeRow(num(1)) },
      }),
      sheet: name,
    });
    expect(result.defaultSheet).toBe(name);
    expect(result.previewRows).toEqual([{ a: 1 }]);
  });

  it("ignores damage in a tab that was not chosen", async () => {
    const file = makeWorkbookFile({
      sheets: { Good: makeRow(text("a")) + makeRow(num(1)), Bad: "" },
      parts: { "xl/worksheets/sheet2.xml": "<malformed" },
    });
    expect((await _sniff({ file })).previewRows).toEqual([{ a: 1 }]);
  });

  it("refuses out-of-order cells and truncated worksheet XML without breaking DuckDB", async () => {
    const outOfOrder = _sheet(
      '<row r="1"><c r="C1"><v>3</v></c><c r="A1"><v>1</v></c></row>',
    );
    const truncated = makeWorkbookFile({
      sheets: { Data: "" },
      parts: {
        "xl/worksheets/sheet1.xml":
          '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData><row r="1"><c r="A1"><v>1</v></c></row>',
      },
    });
    await expect(_sniff({ file: outOfOrder })).rejects.toMatchObject({
      code: "not-a-workbook",
    });
    await expect(_sniff({ file: truncated })).rejects.toMatchObject({
      code: "not-a-workbook",
    });
    expect(wasm.query("SELECT 1 AS ok")).toEqual([{ ok: 1 }]);
  });

  it("recovers from DuckDB invalidation on an out-of-bounds shared string index", async () => {
    const damaged = makeWorkbookFile({
      sheets: {
        Data: [
          '<row r="1"><c r="A1" t="s"><v>0</v></c></row>',
          '<row r="2"><c r="A2" t="s"><v>99</v></c></row>',
        ].join(""),
      },
      sharedStrings: ["only"],
    });
    await expect(_sniff({ file: damaged })).rejects.toMatchObject({
      code: "not-a-workbook",
    });
    expect(wasm.query("SELECT 1 AS ok")).toEqual([{ ok: 1 }]);

    const valid = _sheet(`${makeRow(text("a"))}${makeRow(num(7))}`);
    const recovered = await _sniff({ file: valid });
    expect(recovered.previewRows).toEqual([{ a: 7 }]);
    expect(
      await _queryParquet({
        parquet: recovered.parquetData,
        select: "a::INT AS a",
      }),
    ).toEqual([{ a: 7 }]);
  });

  it("ignores an out-of-bounds shared string below the table when reading headers", async () => {
    const file = makeWorkbookFile({
      sheets: {
        Data: [
          '<row r="1"><c r="A1" t="s"><v>0</v></c></row>',
          '<row r="2"><c r="A2"><v>42</v></c></row>',
          '<row r="4"><c r="A4" t="s"><v>99</v></c></row>',
        ].join(""),
      },
      sharedStrings: ["ok"],
    });
    const result = await _sniff({ file });
    expect(result.previewRows).toEqual([{ ok: 42 }]);
    expect(wasm.query("SELECT 1 AS ok")).toEqual([{ ok: 1 }]);
  });
});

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
