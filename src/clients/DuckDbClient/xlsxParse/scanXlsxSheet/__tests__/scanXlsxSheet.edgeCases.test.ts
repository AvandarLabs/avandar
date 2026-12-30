import { strToU8, zipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { CELL_KIND } from "@/clients/DuckDbClient/xlsxParse/XlsxCellKind";
import { scanXlsxSheet } from "../scanXlsxSheet";
import type { XlsxNumberFormatKind } from "@/clients/DuckDbClient/xlsxParse/XlsxNumberFormat/XlsxNumberFormat";

const PATH = "xl/worksheets/sheet1.xml";

type ScanTestOptions = {
  bytes: Uint8Array;
  signal?: AbortSignal;
  hasHeader?: boolean;
  rowsToSkip?: number;
  expectedColumnCount?: number;
  isDate1904?: boolean;
  styleKinds?: XlsxNumberFormatKind[];
};

function _scan({
  bytes,
  signal,
  hasHeader = false,
  rowsToSkip = 0,
  expectedColumnCount,
  isDate1904 = false,
  styleKinds = [],
}: ScanTestOptions) {
  return scanXlsxSheet({
    bytes,
    sheetPath: PATH,
    workbook: { isDate1904, styleKinds },
    hasHeader,
    rowsToSkip,
    expectedColumnCount,
    signal,
  });
}

function _zip(sheetData: string): Uint8Array {
  return zipSync({ [PATH]: strToU8(`<sheetData>${sheetData}</sheetData>`) });
}

describe("scanXlsxSheet edge cases", () => {
  it("includes the last row when the sheetData closing tag contains a space", async () => {
    const bytes = zipSync({
      [PATH]: strToU8("<sheetData><row><c><v>1</v></c></row></sheetData >"),
    });
    await expect(_scan({ bytes })).resolves.toMatchObject({ rowCount: 1 });
  });

  it("keeps offset rows and saved column bounds with spaced XML attributes", async () => {
    const bytes = zipSync({
      [PATH]: strToU8(
        '<worksheet><dimension ref = "B4:D4"/><sheetData><row r = "4"><c r = "C4"><v>1</v></c></row></sheetData></worksheet>',
      ),
    });
    const table = await _scan({ bytes, expectedColumnCount: 3 });
    expect(table?.firstDataRow).toBe(4);
    expect(table?.columns).toMatchObject([
      { letters: "B", type: "VARCHAR" },
      { letters: "C", type: "BIGINT" },
      { letters: "D", type: "VARCHAR" },
    ]);
  });

  it.each([
    [
      "out-of-order rows",
      _zip(
        '<row r="1"><c r="A1"><v>1</v></c></row><row r="2"><c r="A2"><v>2</v></c></row><row r="1"><c r="B1"><v>3</v></c></row>',
      ),
    ],
    [
      "duplicate rows",
      _zip(
        '<row r="1"><c r="A1"><v>1</v></c></row><row r="1"><c r="B1"><v>2</v></c></row>',
      ),
    ],
    [
      "out-of-order cells",
      _zip('<row r="1"><c r="C1"><v>3</v></c><c r="A1"><v>1</v></c></row>'),
    ],
    [
      "duplicate cells",
      _zip('<row r="1"><c r="A1"><v>1</v></c><c r="A1"><v>2</v></c></row>'),
    ],
    [
      "a cell reference on another row",
      _zip('<row r="1"><c r="A5"><v>1</v></c></row>'),
    ],
    [
      "a malformed cell reference",
      _zip('<row r="1"><c r="BAD"><v>1</v></c></row>'),
    ],
    [
      "a malformed row reference",
      _zip('<row r="bad"><c r="A1"><v>1</v></c></row>'),
    ],
    [
      "truncated worksheet XML without closing sheetData",
      zipSync({
        [PATH]: strToU8(
          '<worksheet><sheetData><row r="1"><c r="A1"><v>1</v></c></row>',
        ),
      }),
    ],
  ])("refuses %s as not-a-workbook", async (_, bytes) => {
    await expect(_scan({ bytes })).rejects.toMatchObject({
      code: "not-a-workbook",
    });
  });

  it("classifies non-decimal numeric literals and NBSP as text while keeping ASCII-padded decimals numeric", async () => {
    const bytes = _zip(
      [
        '<row r="1"><c r="A1"><v>0x10</v></c><c r="B1"><v>0b10</v></c><c r="C1"><v>0o10</v></c><c r="D1"><v>\u00A042</v></c><c r="E1"><v> 42 </v></c><c r="F1"><v>\t1.5e2\r\n</v></c></row>',
        '<row r="2"><c r="A2"><v>5</v></c><c r="B2"><v>5</v></c><c r="C2"><v>5</v></c><c r="D2"><v>5</v></c><c r="E2"><v>7</v></c><c r="F2"><v>3</v></c></row>',
      ].join(""),
    );
    const table = await _scan({ bytes });
    expect(
      table?.columns.map((column) => {
        return `${column.letters}:${column.type}`;
      }),
    ).toEqual([
      "A:VARCHAR",
      "B:VARCHAR",
      "C:VARCHAR",
      "D:VARCHAR",
      "E:BIGINT",
      "F:BIGINT",
    ]);
  });

  it("emits blank cellKinds for valueless shared-string cells while preserving column types and blank headers", async () => {
    const bytes = _zip(
      [
        '<row r="1"><c r="A1" t="s"><v>1</v></c><c r="B1" t="s"/><c r="C1" t="s"><v>2</v></c><c r="D1" t="s"><v>3</v></c></row>',
        '<row r="2"><c r="A2"><v>1</v></c><c r="B2" t="s"/><c r="C2" t="s"><v>1</v></c><c r="D2"><v>10</v></c></row>',
        '<row r="3"><c r="A3" t="s"/><c r="B3" t="s"></c><c r="C3" t="s"><v/></c><c r="D3"><v>20</v></c></row>',
        '<row r="4"><c r="A4" t="s"><v></v></c><c r="B4" t="s"><v>   </v></c><c r="C4" t="s"><v>   </v></c><c r="D4"><v>30</v></c></row>',
      ].join(""),
    );
    const table = await _scan({ bytes, hasHeader: true });
    expect(table).toEqual({
      headerRow: 1,
      firstDataRow: 2,
      rowCount: 3,
      columns: [
        {
          letters: "A",
          type: "BIGINT",
          headerKind: CELL_KIND.text,
          cellKinds: Uint8Array.from([
            CELL_KIND.number.charCodeAt(0),
            CELL_KIND.blank.charCodeAt(0),
            CELL_KIND.blank.charCodeAt(0),
          ]),
        },
        {
          letters: "B",
          type: "VARCHAR",
          headerKind: CELL_KIND.blank,
          cellKinds: Uint8Array.from([
            CELL_KIND.blank.charCodeAt(0),
            CELL_KIND.blank.charCodeAt(0),
            CELL_KIND.blank.charCodeAt(0),
          ]),
        },
        {
          letters: "C",
          type: "VARCHAR",
          headerKind: CELL_KIND.text,
          cellKinds: Uint8Array.from([
            CELL_KIND.text.charCodeAt(0),
            CELL_KIND.blank.charCodeAt(0),
            CELL_KIND.blank.charCodeAt(0),
          ]),
        },
        {
          letters: "D",
          type: "BIGINT",
          headerKind: CELL_KIND.text,
          cellKinds: undefined,
        },
      ],
    });
  });

  it("expands column bounds to worksheet dimension only when expectedColumnCount matches exactly", async () => {
    const bytes = zipSync({
      [PATH]: strToU8(
        [
          '<worksheet><dimension ref="A1:D2"/><sheetData>',
          '<row r="1"><c r="A1" s="0"/><c r="B1" t="inlineStr"><is><t>count</t></is></c><c r="C1" s="1"><v>46027</v></c><c r="D1" s="0"/></row>',
          '<row r="2"><c r="A2" s="0"/><c r="B2"><v>10</v></c><c r="C2" s="1"><v>46027</v></c><c r="D2" s="0"/></row>',
          "</sheetData></worksheet>",
        ].join(""),
      ),
    });

    const newImport = await _scan({
      bytes,
      hasHeader: true,
      styleKinds: ["general", "date"],
    });
    expect(
      newImport?.columns.map((column) => {
        return `${column.letters}:${column.type}:${column.headerKind}`;
      }),
    ).toEqual(["B:BIGINT:t", "C:DATE:d"]);

    const resync = await _scan({
      bytes,
      hasHeader: true,
      expectedColumnCount: 4,
      styleKinds: ["general", "date"],
    });
    expect(
      resync?.columns.map((column) => {
        return `${column.letters}:${column.type}:${column.headerKind}`;
      }),
    ).toEqual(["A:VARCHAR:-", "B:BIGINT:t", "C:DATE:d", "D:VARCHAR:-"]);

    const mismatched = await _scan({
      bytes,
      hasHeader: true,
      expectedColumnCount: 3,
      styleKinds: ["general", "date"],
    });
    expect(
      mismatched?.columns.map((column) => {
        return `${column.letters}:${column.type}:${column.headerKind}`;
      }),
    ).toEqual(["B:BIGINT:t", "C:DATE:d"]);
  });

  it.each([
    ["out-of-range", "XFE1:XFF2"],
    ["reversed", "D1:A2"],
  ])("ignores %s dimension references during resync", async (_, ref) => {
    const bytes = zipSync({
      [PATH]: strToU8(
        `<worksheet><dimension ref="${ref}"/><sheetData><row r="1"><c r="B1"><v>1</v></c><c r="C1"><v>2</v></c></row></sheetData></worksheet>`,
      ),
    });
    const table = await _scan({ bytes, expectedColumnCount: 4 });
    expect(
      table?.columns.map((column) => {
        return column.letters;
      }),
    ).toEqual(["B", "C"]);
  });

  it("refuses dimension expansion that exceeds the 20 million cell limit", async () => {
    const rows = Array.from({ length: 1_221 }, (_, index) => {
      const row = index + 1;
      return `<row r="${row}"><c r="A${row}"><v>1</v></c></row>`;
    }).join("");
    const bytes = zipSync({
      [PATH]: strToU8(
        `<worksheet><dimension ref="A1:XFD1221"/><sheetData>${rows}</sheetData></worksheet>`,
      ),
    });
    await expect(
      _scan({ bytes, expectedColumnCount: 16_384 }),
    ).rejects.toMatchObject({ code: "table-too-large" });
  });

  it("reads a prefixed dimension tag split across chunk boundaries", async () => {
    const padding = " ".repeat(65_505);
    const bytes = zipSync({
      [PATH]: strToU8(
        `<worksheet><sheetPr ${padding}/><x:dimension ref='A1:D2'/><sheetData><row r="1"><c r="B1"><v>1</v></c><c r="C1"><v>2</v></c></row></sheetData></worksheet>`,
      ),
    });
    const table = await _scan({ bytes, expectedColumnCount: 4 });
    expect(
      table?.columns.map((column) => {
        return column.letters;
      }),
    ).toEqual(["A", "B", "C", "D"]);
  });

  it("rejects long digit runs ending in text in linear time while keeping decimal variants numeric", async () => {
    const longBadNumber = `${"1".repeat(32_767)}x`;
    const bytes = _zip(
      `<row r="1"><c r="A1"><v>${longBadNumber}</v></c><c r="B1"><v>5.</v></c><c r="C1"><v>.5</v></c><c r="D1"><v>5.25</v></c><c r="E1"><v>-1.5E+2</v></c></row>`,
    );
    const start = performance.now();
    const table = await _scan({ bytes });
    const elapsedMs = performance.now() - start;

    expect(elapsedMs).toBeLessThan(100);
    expect(
      table?.columns.map((column) => {
        return `${column.letters}:${column.type}`;
      }),
    ).toEqual(["A:VARCHAR", "B:BIGINT", "C:DOUBLE", "D:DOUBLE", "E:BIGINT"]);
  });
});
