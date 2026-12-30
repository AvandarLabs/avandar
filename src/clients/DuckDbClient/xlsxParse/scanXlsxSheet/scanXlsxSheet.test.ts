import { strToU8, Zip, ZipDeflate, ZipPassThrough, zipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { CELL_KIND } from "@/clients/DuckDbClient/xlsxParse/XlsxCellKind";
import { scanXlsxSheet } from "./scanXlsxSheet";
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

/** Zips the way streaming writers do: without sizes in the part headers. */
function _zipWithoutSizes({
  sheetData,
  stored = false,
}: {
  sheetData: string;
  stored?: boolean;
}): Uint8Array {
  const chunks: Uint8Array[] = [];
  const zip = new Zip((error, chunk) => {
    if (error) {
      throw error;
    }
    chunks.push(chunk);
  });
  const sheet = stored
    ? new ZipPassThrough(PATH)
    : new ZipDeflate(PATH, { level: 0 });
  zip.add(sheet);
  sheet.push(strToU8(`<sheetData>${sheetData}</sheetData>`), true);
  zip.end();
  return Uint8Array.from(
    chunks.flatMap((chunk) => {
      return Array.from(chunk);
    }),
  );
}

describe("scanXlsxSheet", () => {
  it("reads prefixed cells that are split across chunks", async () => {
    const rowCount = 20_000;
    const rows = Array.from({ length: rowCount }, (_, index) => {
      const random = Math.imul(index, 2_654_435_761) >>> 0;
      return `<x:row r="${index + 1}"><x:c r="A${index + 1}"><x:v>${random}</x:v></x:c><x:c r="B${index + 1}" t="inlineStr"><x:is><x:t>é${random}</x:t></x:is></x:c></x:row>`;
    });
    const table = await _scan({ bytes: _zip(rows.join("")) });
    expect(table).toMatchObject({
      rowCount,
      columns: [
        { letters: "A", type: "BIGINT" },
        { letters: "B", type: "VARCHAR" },
      ],
    });
  });

  it("reads a part whose data looks like the end of the part", async () => {
    const marker = "PK\u0007\u0008";
    const sheetData = `<row><c t="inlineStr"><is><t>${marker}${"x".repeat(40)}</t></is></c></row><row><c><v>2</v></c></row>`;
    const deflated = await _scan({ bytes: _zipWithoutSizes({ sheetData }) });
    const stored = await _scan({
      bytes: _zipWithoutSizes({ sheetData, stored: true }),
    });
    expect(deflated?.rowCount).toBe(2);
    expect(stored?.rowCount).toBe(2);
  });

  it("counts blank cells inside the table towards the limit of 20 million", async () => {
    const row =
      '<row r="1"><c r="A1"><v>1</v></c><c r="XFD1"><v>1</v></c></row>';
    const rows = (count: number) => {
      return Array.from({ length: count }, (_, index) => {
        return row.replaceAll('1"', `${index + 1}"`);
      }).join("");
    };
    // 16,384 columns: 1,220 rows fit and 1,221 do not.
    await expect(_scan({ bytes: _zip(rows(1220)) })).resolves.toMatchObject({
      rowCount: 1220,
    });
    await expect(_scan({ bytes: _zip(rows(1221)) })).rejects.toMatchObject({
      code: "table-too-large",
    });
  });

  it("stops scanning at the blank row before a formatted-but-empty tail", async () => {
    const emptyTail = Array.from({ length: 5_000 }, (_, index) => {
      const row = index + 3;
      const style = Math.imul(row, 2_654_435_761) >>> 0;
      return `<row r="${row}"><c r="A${row}" s="${style}"/></row>`;
    }).join("");
    const bytes = _zip(
      `<row r="1"><c r="A1"><v>1</v></c></row><row r="2"><c r="A2" s="1"/></row>${emptyTail}`,
    );
    // Corrupt bytes past the first streamed chunks so reading the tail fails.
    bytes.subarray(16_384).fill(0xff);
    await expect(_scan({ bytes })).resolves.toMatchObject({
      rowCount: 1,
      columns: [{ letters: "A", type: "BIGINT" }],
    });
  });

  it("stops on a self-closing sheetData element and skips large preambles", async () => {
    const trailing = Array.from({ length: 5_000 }, (_, index) => {
      const id = Math.imul(index, 2_654_435_761) >>> 0;
      return `<mergeCell ref="A${id}:B${id}"/>`;
    }).join("");
    const selfClosing = zipSync({
      [PATH]: strToU8(
        `<worksheet><x:sheetData /><mergeCells>${trailing}</mergeCells></worksheet>`,
      ),
    });
    selfClosing.subarray(16_384).fill(0xff);
    await expect(_scan({ bytes: selfClosing })).resolves.toBeUndefined();

    const colsPreamble = '<col min="1" max="1" width="12"/>'.repeat(6_000);
    const withPreamble = zipSync({
      [PATH]: strToU8(
        `<worksheet><cols>${colsPreamble}</cols><sheetData><row r="1"><c r="A1"><v>7</v></c></row></sheetData></worksheet>`,
      ),
    });
    await expect(_scan({ bytes: withPreamble })).resolves.toMatchObject({
      rowCount: 1,
      columns: [{ letters: "A", type: "BIGINT" }],
    });
  });

  it("stops when it is cancelled", async () => {
    const controller = new AbortController();
    const rows = "<row><c><v>1</v></c></row>".repeat(300_000);
    const scan = _scan({ bytes: _zip(rows), signal: controller.signal });
    controller.abort();
    await expect(scan).rejects.toMatchObject({ name: "AbortError" });
  });

  it("rejects with AbortError when given an already-aborted signal on a small sheet", async () => {
    const controller = new AbortController();
    controller.abort();
    await expect(
      _scan({
        bytes: _zip('<row r="1"><c r="A1"><v>1</v></c></row>'),
        signal: controller.signal,
      }),
    ).rejects.toMatchObject({ name: "AbortError" });
  });

  it("refuses missing worksheet parts and out-of-range row or column coordinates", async () => {
    await expect(
      _scan({ bytes: zipSync({ "other.xml": strToU8("<x/>") }) }),
    ).rejects.toMatchObject({ code: "not-a-workbook" });
    await expect(
      _scan({ bytes: _zip('<row r="0"><c r="A1"><v>1</v></c></row>') }),
    ).rejects.toMatchObject({ code: "not-a-workbook" });
    await expect(
      _scan({
        bytes: _zip('<row r="1048577"><c r="A1048577"><v>1</v></c></row>'),
      }),
    ).rejects.toMatchObject({ code: "not-a-workbook" });
    await expect(
      _scan({ bytes: _zip('<row r="1"><c r="XFE1"><v>1</v></c></row>') }),
    ).rejects.toMatchObject({ code: "not-a-workbook" });
  });

  it("finds a skipped non-A1 table spanning header and data bounds", async () => {
    const bytes = _zip(
      [
        '<row r="2"><c r="C2" s="1"/></row>',
        '<row r="4"><c r="C4" t="inlineStr"><is><t>Left</t></is></c><c r="D4"><v>10</v></c><c r="E4" s="1"><v>46027</v></c></row>',
        '<row r="5"><c r="D5"><v>100</v></c><c r="F5"><v>200</v></c></row>',
      ].join(""),
    );
    const table = await _scan({
      bytes,
      hasHeader: true,
      rowsToSkip: 2,
      styleKinds: ["general", "date"],
    });
    expect(table).toEqual({
      headerRow: 4,
      firstDataRow: 5,
      rowCount: 1,
      columns: [
        {
          letters: "C",
          type: "VARCHAR",
          headerKind: "t",
          cellKinds: undefined,
        },
        { letters: "D", type: "BIGINT", headerKind: "n", cellKinds: undefined },
        {
          letters: "E",
          type: "VARCHAR",
          headerKind: "d",
          cellKinds: undefined,
        },
        { letters: "F", type: "BIGINT", headerKind: "-", cellKinds: undefined },
      ],
    });
  });

  it("returns undefined for empty and header-only worksheets", async () => {
    await expect(_scan({ bytes: _zip("") })).resolves.toBeUndefined();
    await expect(
      _scan({ bytes: _zip('<row r="1"><c r="A1" s="1"/></row>') }),
    ).resolves.toBeUndefined();
    await expect(
      _scan({
        bytes: _zip('<row r="1"><c r="A1" t="s"><v>0</v></c></row>'),
        hasHeader: true,
      }),
    ).resolves.toBeUndefined();
  });

  it("reads single-quoted attributes and treats self-closing v tags as blank", async () => {
    const bytes = _zip(
      [
        "<row r='2'><c r='B2' s='1'><v>46027</v></c><c r='C2' t='b'><v>1</v></c><c r='D2'><v xml:space='preserve'>42</v></c></row>",
        "<row r='3'><c r='B3' s='1'><v />\n</c><c r='C3' t='b'><v xml:space='preserve' />\n</c><c r='D3'><v>7</v></c></row>",
      ].join(""),
    );
    const table = await _scan({ bytes, styleKinds: ["general", "date"] });
    expect(table).toMatchObject({
      firstDataRow: 2,
      rowCount: 2,
      columns: [
        { letters: "B", type: "DATE" },
        { letters: "C", type: "BOOLEAN" },
        { letters: "D", type: "BIGINT" },
      ],
    });
  });

  it("sizes mixed-column cellKinds to exact rowCount with blank codes on gaps", async () => {
    const shortBytes = _zip(
      [
        '<row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1"><v>1</v></c></row>',
        '<row r="2"><c r="B2"><v>2</v></c></row>',
        '<row r="3"><c r="A3"><v>42</v></c><c r="B3"><v>3</v></c></row>',
        '<row r="4"><c r="A4" s="1"><v>46027</v></c><c r="B4"><v>4</v></c></row>',
      ].join(""),
    );
    const shortTable = await _scan({
      bytes: shortBytes,
      styleKinds: ["general", "date"],
    });
    expect(shortTable?.columns[0]?.cellKinds).toEqual(
      Uint8Array.from([
        CELL_KIND.text.charCodeAt(0),
        CELL_KIND.blank.charCodeAt(0),
        CELL_KIND.number.charCodeAt(0),
        CELL_KIND.date.charCodeAt(0),
      ]),
    );
    expect(shortTable?.columns[1]?.cellKinds).toBeUndefined();

    const trailingRows = Array.from({ length: 1_028 }, (_, index) => {
      const row = index + 3;
      return `<row r="${row}"><c r="B${row}"><v>${row}</v></c></row>`;
    }).join("");
    const longBytes = _zip(
      `<row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1"><v>1</v></c></row><row r="2"><c r="A2"><v>5</v></c><c r="B2"><v>2</v></c></row>${trailingRows}`,
    );
    const longTable = await _scan({ bytes: longBytes });
    const paddedKinds = longTable?.columns[0]?.cellKinds;
    expect(paddedKinds?.length).toBe(1_030);
    expect(paddedKinds?.[0]).toBe(CELL_KIND.text.charCodeAt(0));
    expect(paddedKinds?.[1]).toBe(CELL_KIND.number.charCodeAt(0));
    expect(paddedKinds?.[2]).toBe(CELL_KIND.blank.charCodeAt(0));
    expect(paddedKinds?.[1_029]).toBe(CELL_KIND.blank.charCodeAt(0));
  });

  it("infers column types across dates, timestamps, booleans, numbers, and blanks", async () => {
    const styleKinds: XlsxNumberFormatKind[] = [
      "general",
      "date",
      "timestamp",
      "number",
    ];
    const bytes = _zip(
      [
        '<row r="1"><c r="A1" s="1"><v>46027</v></c><c r="B1" s="1"><v>46027.5</v></c><c r="C1" t="b"><v>true</v></c><c r="D1"><v>1.25</v></c><c r="E1"><v>9007199254740993</v></c><c r="F1"><v>42</v></c><c r="G1" s="1"><v>46027</v></c><c r="H1" s="1"><v>46027</v></c><c r="I1" s="1"><v>60</v></c><c r="J1" t="b"><v>1</v></c><c r="K1" t="e"><v>#DIV/0!</v></c></row>',
        '<row r="2"><c r="A2"><v>46028</v></c><c r="B2" s="2"><v>46028</v></c><c r="C2" t="b"><v>0</v></c><c r="D2"><v>2</v></c><c r="E2"><v>1</v></c><c r="F2" t="str"><f>""</f><v></v></c><c r="G2" s="3"><v>46028</v></c><c r="H2"><v>46028.25</v></c><c r="I2" s="1"><v>46027</v></c><c r="J2"><v>1</v></c><c r="K2"><v>1</v></c></row>',
      ].join(""),
    );
    const table = await _scan({ bytes, styleKinds });
    expect(
      table?.columns.map((column) => {
        return `${column.letters}:${column.type}`;
      }),
    ).toEqual([
      "A:DATE",
      "B:TIMESTAMP",
      "C:BOOLEAN",
      "D:DOUBLE",
      "E:DOUBLE",
      "F:BIGINT",
      "G:VARCHAR",
      "H:TIMESTAMP",
      "I:VARCHAR",
      "J:VARCHAR",
      "K:VARCHAR",
    ]);
  });

  it("classifies 1904 dates and ISO dates including midnight and invalid rollovers", async () => {
    const styleKinds: XlsxNumberFormatKind[] = ["general", "date", "timestamp"];
    const table1904 = await _scan({
      bytes: _zip(
        '<row r="1"><c r="A1" s="1"><v>0</v></c><c r="B1" s="1"><v>2957004</v></c></row>',
      ),
      isDate1904: true,
      styleKinds,
    });
    expect(
      table1904?.columns.map((column) => {
        return `${column.letters}:${column.type}`;
      }),
    ).toEqual(["A:DATE", "B:BIGINT"]);

    const isoTable = await _scan({
      bytes: _zip(
        '<row r="1"><c r="A1" t="d"><v>2026-01-05</v></c><c r="B1" t="d" s="1"><v>2026-01-05T00:00:00.000Z</v></c><c r="C1" t="d"><v>2026-01-05T00:00:00Z</v></c><c r="D1" t="d" s="2"><v>2026-01-05</v></c><c r="E1" t="d"><v>2026-01-05T12:30:00+02:00</v></c><c r="F1" t="d"><v>2026-02-30</v></c></row>',
      ),
      styleKinds,
    });
    expect(
      isoTable?.columns.map((column) => {
        return `${column.letters}:${column.type}`;
      }),
    ).toEqual([
      "A:DATE",
      "B:DATE",
      "C:TIMESTAMP",
      "D:TIMESTAMP",
      "E:TIMESTAMP",
      "F:VARCHAR",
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
});
