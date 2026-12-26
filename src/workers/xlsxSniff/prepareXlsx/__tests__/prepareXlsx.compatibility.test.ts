import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import { describe, expect, it } from "vitest";
import * as XLSX from "xlsx";
import { readXlsxRows } from "../../xlsxCalendar/readXlsxRows";
import { XlsxXml } from "../../xlsxCalendar/XlsxXml";
import { prepareXlsx } from "../prepareXlsx";

const SHEET = "xl/worksheets/sheet1.xml";
const STYLES = "xl/styles.xml";
const RELS = "xl/_rels/workbook.xml.rels";
const NS = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";

function _archive(sheet: XLSX.WorkSheet, date1904 = false) {
  const book = XLSX.utils.book_new();
  book.Workbook = { WBProps: { date1904 } };
  XLSX.utils.book_append_sheet(book, sheet, "North");
  return unzipSync(
    new Uint8Array(XLSX.write(book, { type: "array", bookType: "xlsx" })),
  );
}

function _xml({
  rows,
  dimension,
}: {
  rows: string;
  dimension: string;
}): Uint8Array<ArrayBuffer> {
  return strToU8(
    `<worksheet xmlns="${NS}"><dimension ref="${dimension}"/><sheetData>${rows}</sheetData></worksheet>`,
  );
}

function _legacyHeaderNames(rows: unknown[]): string[] {
  const firstRow = rows[0];
  if (!firstRow || typeof firstRow !== "object") {
    throw new Error("Expected a legacy worksheet row");
  }
  return Object.keys(firstRow);
}

function _prepare({
  archive,
  options = {},
}: {
  archive: ReturnType<typeof _archive>;
  options?: Omit<Parameters<typeof prepareXlsx>[0], "bytes" | "maxPreviewRows">;
}) {
  return prepareXlsx({
    bytes: Uint8Array.from(zipSync(archive)).buffer,
    maxPreviewRows: 10,
    ...options,
  });
}

describe("workbook compatibility", () => {
  it.each([false, true])(
    "applies skip from leading styled blanks (header=%s)",
    (hasHeader) => {
      const archive = _archive(XLSX.utils.aoa_to_sheet([[1]]));
      archive[SHEET] = _xml({
        rows: '<row r="1"><c r="A1" s="0"/></row><row r="2"><c r="A2"><v>42</v></c></row><row r="3"><c r="A3"><v>43</v></c></row>',
        dimension: "A1:A2",
      });
      const prepared = _prepare({
        archive,
        options: { hasHeader, rowsToSkip: 1 },
      });
      expect(prepared.previewRows).toEqual(
        hasHeader ? [{ "42": 43 }] : [{ A: 42 }, { A: 43 }],
      );
    },
  );

  it("stores high sparse column indices without padding rows", () => {
    const parsed = readXlsxRows({
      bytes: _xml({
        rows: '<row r="1"><c r="XFD1"><v>42</v></c></row>',
        dimension: "XFD1:XFD1",
      }),
      styles: [],
      strings: [],
    });
    expect(parsed.rows).toBeInstanceOf(Map);
    expect(parsed.rows.get(0)?.size).toBe(1);
  });

  it("stops at blank inline stubs but keeps explicit empty strings", () => {
    const archive = _archive(XLSX.utils.aoa_to_sheet([[1]]));
    archive[SHEET] = _xml({
      rows: '<row r="1"><c r="A1"><v>42</v></c></row><row r="2"><c r="A2" t="inlineStr"><is><t/></is></c></row><row r="3"><c r="A3" t="inlineStr"/></row><row r="4"><c r="A4"><v>99</v></c></row>',
      dimension: "A1:A4",
    });
    expect(
      _prepare({ archive, options: { hasHeader: false } }).previewRows,
    ).toEqual([{ A: "42" }, { A: "" }]);
  });

  it("keeps a numeric column typed across a formatting-only inline cell", () => {
    const archive = _archive(XLSX.utils.aoa_to_sheet([[1]]));
    archive[SHEET] = _xml({
      rows: '<row r="1"><c r="A1"><v>42</v></c><c r="B1"><v>7</v></c></row><row r="2"><c r="A2" t="inlineStr"/><c r="B2"><v>8</v></c></row>',
      dimension: "A1:B2",
    });
    const prepared = _prepare({ archive, options: { hasHeader: false } });
    expect(prepared.previewRows).toEqual([
      { A: 42, B: 7 },
      { A: null, B: 8 },
    ]);
    expect(prepared.columns[0]?.column_type).toBe("BIGINT");
  });

  it("resolves package names case-insensitively without resolving unused targets", () => {
    const archive = _archive(XLSX.utils.aoa_to_sheet([[1]]));
    archive["/XL/WORKSHEETS/Sheet1.XML"] = archive[SHEET]!;
    delete archive[SHEET];
    archive[RELS] = strToU8(
      strFromU8(archive[RELS]!).replace(
        "</Relationships>",
        '<Relationship Id="unused" Type="unused" Target="../../50%_chart.png"/></Relationships>',
      ),
    );
    expect(
      _prepare({ archive, options: { hasHeader: false } }).previewRows,
    ).toEqual([{ A: 1 }]);
  });

  it("rejects duplicate package parts under ASCII case folding", () => {
    const archive = _archive(XLSX.utils.aoa_to_sheet([[1]]));
    archive["XL/WORKSHEETS/Sheet1.XML"] = archive[SHEET]!;
    expect(() => {
      return _prepare({ archive });
    }).toThrow("Duplicate workbook part");
  });

  it("rejects an external styles reference instead of ignoring its date evidence", () => {
    const sheet = XLSX.utils.aoa_to_sheet([["day"], [46027]]);
    sheet.A2!.z = "yyyy-mm-dd";
    const archive = _archive(sheet);
    archive[RELS] = strToU8(
      strFromU8(archive[RELS]!).replace(
        /(<Relationship[^>]*Type="[^"]*\/styles"[^>]*?)\/>/,
        '$1 TargetMode="External"/>',
      ),
    );
    expect(() => {
      return _prepare({ archive });
    }).toThrow(/relationship/i);
  });

  it("rejects a relationship table above the metadata entry budget", () => {
    const archive = _archive(XLSX.utils.aoa_to_sheet([[1]]));
    const extra = Array.from({ length: 100_001 }, (_, i) => {
      return `<Relationship Id="extra${i}" Type="unused" Target="unused"/>`;
    }).join("");
    archive[RELS] = strToU8(
      strFromU8(archive[RELS]!).replace(
        "</Relationships>",
        `${extra}</Relationships>`,
      ),
    );
    expect(() => {
      return _prepare({ archive });
    }).toThrow(/relationship/i);
  });

  it("rejects inconsistent stored ZIP part sizes", () => {
    const bytes = zipSync({ "sheet.xml": strToU8("abcd") }, { level: 0 });
    const view = new DataView(bytes.buffer);
    const central = bytes.findIndex((value, i) => {
      return (
        value === 0x50 &&
        bytes[i + 1] === 0x4b &&
        bytes[i + 2] === 1 &&
        bytes[i + 3] === 2
      );
    });
    view.setUint32(central + 24, 1, true);
    expect(() => {
      return XlsxXml.readXlsxPart({ bytes: bytes, path: "sheet.xml" });
    }).toThrow();
  });

  it.each([41, 42, 43, 44, 34, 35, 52, 53, 55, 56, 75, 76, 78, 79, 80])(
    "does not infer calendar for builtin %s",
    (id) => {
      const sheet = XLSX.utils.aoa_to_sheet([["value"], [46027], [4]]);
      sheet.A2!.z = "yyyy-mm-dd";
      sheet.A3!.z = "0.0000";
      const archive = _archive(sheet);
      const styles = strFromU8(archive[STYLES]!);
      expect(styles).toContain('<xf numFmtId="61"');
      archive[STYLES] = strToU8(
        styles.replace(/<xf numFmtId="61"/g, `<xf numFmtId="${id}"`),
      );
      expect(_prepare({ archive }).previewRows).toEqual([
        { value: "2026-01-05" },
        { value: "4" },
      ]);
    },
  );

  it.each([
    [77, "2026-01-05 00:00:00.000", "TIMESTAMP"],
    [81, "2026-01-05", "DATE"],
  ])(
    "recognizes unambiguous Thai calendar format %s",
    (id, value, columnType) => {
      const sheet = XLSX.utils.aoa_to_sheet([["value"], [46027]]);
      sheet.A2!.z = "yyyy-mm-dd";
      const archive = _archive(sheet);
      const styles = strFromU8(archive[STYLES]!);
      expect(styles).toContain('<xf numFmtId="60"');
      archive[STYLES] = strToU8(
        styles.replace(/<xf numFmtId="60"/g, `<xf numFmtId="${id}"`),
      );
      const result = _prepare({ archive });
      expect(result.previewRows).toEqual([{ value }]);
      expect(result.columns[0]?.column_type).toBe(columnType);
    },
  );

  it("honors an explicit format over an ambiguous builtin ID", () => {
    const sheet = XLSX.utils.aoa_to_sheet([["value"], [46027]]);
    sheet.A2!.z = "yyyy-mm-dd";
    const archive = _archive(sheet);
    archive[STYLES] = strToU8(
      strFromU8(archive[STYLES]!).replaceAll('numFmtId="60"', 'numFmtId="55"'),
    );
    expect(_prepare({ archive }).previewRows).toEqual([
      { value: "2026-01-05" },
    ]);
  });

  it.each([42, 44])(
    "does not turn accounting measures into dates (format %s)",
    (id) => {
      const sheet = XLSX.utils.aoa_to_sheet([["value"], [46027], [4]]);
      sheet.A2!.z = "yyyy-mm-dd";
      sheet.A3!.z = "0.0000";
      const archive = _archive(sheet);
      archive[STYLES] = strToU8(
        strFromU8(archive[STYLES]!).replace(
          /<xf numFmtId="61"/g,
          `<xf numFmtId="${id}"`,
        ),
      );
      expect(_prepare({ archive }).previewRows).toEqual([
        { value: "2026-01-05" },
        { value: "4" },
      ]);
    },
  );

  it("uses the actual serial for a native date condition", () => {
    const sheet = XLSX.utils.aoa_to_sheet([["value"], [46027]]);
    sheet.A2!.z = "[>100]yyyy-mm-dd hh:mm;0.0";
    const archive = _archive(sheet);
    archive[SHEET] = strToU8(
      strFromU8(archive[SHEET]!).replace(
        /(<c r="A2"[^>]*?)><v>46027<\/v>/,
        '$1 t="d"><v>2026-01-05</v>',
      ),
    );
    expect(_prepare({ archive }).previewRows).toEqual([
      { value: "2026-01-05 00:00:00.000" },
    ]);
  });

  it("does not interpret quoted condition text as a format condition", () => {
    const sheet = XLSX.utils.aoa_to_sheet([["value"], [2.5]]);
    sheet.A2!.z = '"quantity [>100] "0.0;yyyy-mm-dd';
    expect(_prepare({ archive: _archive(sheet) }).previewRows).toEqual([
      { value: 2.5 },
    ]);
  });

  it.each([false, true])(
    "matches the actual legacy native date header (1904=%s)",
    (date1904) => {
      const sheet = XLSX.utils.aoa_to_sheet([[46027], [42]]);
      sheet.A1!.z = "m/d/yy hh:mm";
      const archive = _archive(sheet, date1904);
      archive[SHEET] = strToU8(
        strFromU8(archive[SHEET]!).replace(
          /(<c r="A1"[^>]*?)><v>46027<\/v>/,
          '$1 t="d"><v>2026-01-05T00:00:00+03:00</v>',
        ),
      );
      const legacyBook = XLSX.read(zipSync(archive), { type: "array" });
      const legacyRows = XLSX.utils.sheet_to_json(legacyBook.Sheets.North!);
      const expectedOriginalNames = _legacyHeaderNames(legacyRows);
      expect(
        _prepare({ archive, options: { expectedOriginalNames } }).previewRows,
      ).toEqual(legacyRows);
    },
  );

  it("matches legacy 1904 formatted header and escaped tab name", () => {
    const sheet = XLSX.utils.aoa_to_sheet([[46027], [42]]);
    sheet.A1!.z = "m/d/yy";
    const archive = _archive(sheet, true);
    archive["xl/workbook.xml"] = strToU8(
      strFromU8(archive["xl/workbook.xml"]!).replace(
        'name="North"',
        'name="_x005F_x0041_"',
      ),
    );
    const result = _prepare({
      archive,
      options: {
        sheet: "_x0041_",
        expectedOriginalNames: ["1/6/30"],
      },
    });
    expect(result.previewRows).toEqual([{ "1/6/30": 42 }]);
  });
  it.each(['"$"General', "\\$General", 'General" kg"'])(
    "keeps decorated General measures as text beside calendar values (%s)",
    (format) => {
      const sheet = XLSX.utils.aoa_to_sheet([["value"], [46027], [4]]);
      sheet.A2!.z = "yyyy-mm-dd";
      sheet.A3!.z = format;
      expect(_prepare({ archive: _archive(sheet) }).previewRows).toEqual([
        { value: "2026-01-05" },
        { value: "4" },
      ]);
    },
  );

  it("rejects understated deflated part sizes", () => {
    const bytes = zipSync({ "sheet.xml": strToU8(" ".repeat(1000)) });
    const view = new DataView(bytes.buffer);
    const central = bytes.findIndex((value, i) => {
      return (
        value === 0x50 &&
        bytes[i + 1] === 0x4b &&
        bytes[i + 2] === 1 &&
        bytes[i + 3] === 2
      );
    });
    view.setUint32(central + 24, 999, true);
    view.setUint32(22, 999, true);
    expect(() => {
      return XlsxXml.readXlsxPart({ bytes: bytes, path: "sheet.xml" });
    }).toThrow();
  });

  it.each([
    [42, 4],
    [42, -4],
    [44, 4],
    [44, -4],
    [55, 4],
    [5, 4],
  ])("matches actual legacy builtin header %s at %s", (id, amount) => {
    const sheet = XLSX.utils.aoa_to_sheet([[amount], [42]]);
    sheet.A1!.z = "0.0000";
    const archive = _archive(sheet);
    const styles = strFromU8(archive[STYLES]!);
    const custom = /<numFmt numFmtId="(\d+)" formatCode="0.0000"/.exec(
      styles,
    )![1];
    archive[STYLES] = strToU8(
      styles.replace(`<xf numFmtId="${custom}"`, `<xf numFmtId="${id}"`),
    );
    const legacy = XLSX.read(zipSync(archive), { type: "array" });
    const rows = XLSX.utils.sheet_to_json(legacy.Sheets.North!);
    expect(
      _prepare({
        archive,
        options: { expectedOriginalNames: _legacyHeaderNames(rows) },
      }).previewRows,
    ).toEqual(rows);
  });

  it.each(["2026-03-08T04:00:00Z", "2026-11-01T04:00:00Z"])(
    "matches actual legacy native date across DST (%s)",
    (date) => {
      const sheet = XLSX.utils.aoa_to_sheet([[46027], [42]]);
      sheet.A1!.z = "m/d/yy hh:mm";
      const archive = _archive(sheet);
      archive[SHEET] = strToU8(
        strFromU8(archive[SHEET]!).replace(
          /(<c r="A1"[^>]*?)><v>46027<\/v>/,
          `$1 t="d"><v>${date}</v>`,
        ),
      );
      const legacy = XLSX.read(zipSync(archive), { type: "array" });
      const rows = XLSX.utils.sheet_to_json(legacy.Sheets.North!);
      expect(
        _prepare({
          archive,
          options: { expectedOriginalNames: _legacyHeaderNames(rows) },
        }).previewRows,
      ).toEqual(rows);
    },
  );
});
