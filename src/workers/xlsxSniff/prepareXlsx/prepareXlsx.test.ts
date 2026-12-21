import { readFileSync } from "node:fs";
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import { describe, expect, it } from "vitest";
import * as XLSX from "xlsx";
import { prepareXlsx } from "./prepareXlsx";

function _bytes(sheet: XLSX.WorkSheet): ArrayBuffer {
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, sheet, "North");
  return XLSX.write(workbook, { type: "array", bookType: "xlsx" });
}

describe("prepareXlsx", () => {
  it("keeps column identity and the first blank-row boundary", () => {
    const sheet = XLSX.utils.aoa_to_sheet([]);
    XLSX.utils.sheet_add_aoa(
      sheet,
      [["Title", ...Array(23).fill(null), "End"]],
      { origin: "B3" },
    );
    XLSX.utils.sheet_add_aoa(
      sheet,
      [["10", "2", "Name", "name", "Name_2", null, "__proto__", "constructor"]],
      { origin: "B4" },
    );
    XLSX.utils.sheet_add_aoa(
      sheet,
      Array.from({ length: 201 }, (_, i) => {
        return [
          i,
          null,
          "A",
          null,
          null,
          null,
          "p",
          "c",
          i === 200 ? 12 : null,
        ];
      }),
      { origin: "B5" },
    );
    XLSX.utils.sheet_add_aoa(sheet, [["footer"]], { origin: "Z207" });
    sheet["!ref"] = "B3:Z207";
    const result = prepareXlsx({
      bytes: _bytes(sheet),
      rowsToSkip: 1,
      maxPreviewRows: 200,
    });
    expect(
      result.columns.map((c) => {
        return c.column_name;
      }),
    ).toEqual([
      "10",
      "2",
      "Name",
      "name_3",
      "Name_2",
      "column_6",
      "__proto__",
      "constructor",
      "column_9",
    ]);
    expect(result.rowCount).toBe(201);
    expect(result.previewRows).toHaveLength(200);
    expect(result.previewRows[0]).toMatchObject({
      column_6: null,
      column_9: null,
    });
    expect(Object.hasOwn(result.previewRows[0]!, "__proto__")).toBe(true);
  });

  it("widens only the column containing a late conflicting value", async () => {
    const sheet = XLSX.utils.aoa_to_sheet([
      ["note", "cases", "rate", "flag", "id", "gap", "total", "error", "empty"],
      ...Array.from({ length: 701 }, (_, i) => {
        return [
          i === 700 ? "review last" : i,
          i + 1,
          i === 200 ? 2.5 : 2,
          i % 2 === 1,
          "0012",
          null,
          3,
          null,
          "",
        ];
      }),
    ]);
    sheet.G2 = { t: "n", f: "1+2", v: 3 };
    sheet.H2 = { t: "e", v: 7 };
    const bytes = _bytes(sheet);
    const result = prepareXlsx({ bytes, maxPreviewRows: 200 });
    expect(
      result.columns.map((c) => {
        return c.column_type;
      }),
    ).toEqual([
      "VARCHAR",
      "BIGINT",
      "DOUBLE",
      "BOOLEAN",
      "VARCHAR",
      "VARCHAR",
      "BIGINT",
      "VARCHAR",
      "VARCHAR",
    ]);
    expect(result.previewRows[0]).toEqual({
      note: "0",
      cases: 1,
      rate: 2,
      flag: false,
      id: "0012",
      gap: null,
      total: 3,
      error: "#DIV/0!",
      empty: "",
    });
    expect(result.rowCount).toBe(701);
    expect((await result.csvFile.text()).split("\n")[0]).toBe(
      '"0","1","2","false","0012",,"3","#DIV/0!",""',
    );
    const noPreview = prepareXlsx({ bytes, maxPreviewRows: 0 });
    expect(noPreview.previewRows).toEqual([]);
    expect(noPreview.rowCount).toBe(701);
    expect(await noPreview.csvFile.text()).toBe(await result.csvFile.text());
  });

  it("uses absolute column letters without headers", () => {
    const sheet = XLSX.utils.aoa_to_sheet([]);
    XLSX.utils.sheet_add_aoa(
      sheet,
      [[0, null, false], [null, " ", null], [""]],
      { origin: "B3" },
    );
    sheet["!ref"] = "B3:D5";
    const result = prepareXlsx({
      bytes: _bytes(sheet),
      hasHeader: false,
      maxPreviewRows: 200,
    });
    expect(
      result.columns.map((c) => {
        return c.column_name;
      }),
    ).toEqual(["B", "C", "D"]);
    expect(result.rowCount).toBe(3);
    expect(result.previewRows[0]).toEqual({ B: "0", C: null, D: false });
  });

  it("returns no data for an empty, header-only or over-skipped sheet", () => {
    const bytes = _bytes(XLSX.utils.aoa_to_sheet([["header"]]));
    [
      prepareXlsx({ bytes, maxPreviewRows: 200 }),
      prepareXlsx({ bytes, rowsToSkip: 8, maxPreviewRows: 200 }),
      prepareXlsx({
        bytes: _bytes(XLSX.utils.aoa_to_sheet([])),
        maxPreviewRows: 200,
      }),
    ].forEach((result) => {
      expect(result.previewRows).toEqual([]);
      expect(result.rowCount).toBe(0);
      expect(result.columns).toEqual([]);
    });
    expect(() => {
      return prepareXlsx({ bytes, sheet: "Missing", maxPreviewRows: 200 });
    }).toThrow();
  });

  it("selects exactly one tab from a real workbook", () => {
    const bytes = Uint8Array.from(
      readFileSync("tests/data/multi-sheet-regions/multi-sheet-regions.xlsx"),
    ).buffer;
    const north = prepareXlsx({ bytes, maxPreviewRows: 200 });
    expect(north.sheets).toEqual(["North", "South", "West"]);
    expect(north.defaultSheet).toBe("North");
    expect(north.previewRows).toEqual([{ city: "Northport", cases: 101 }]);
    const south = prepareXlsx({ bytes, sheet: "South", maxPreviewRows: 200 });
    expect(south.defaultSheet).toBe("South");
    expect(south.previewRows).toEqual([
      { city: "Southbank", cases: 202 },
      { city: "Southfield", cases: 203 },
    ]);
  });

  it("keeps unsafe integral numbers as DOUBLE and mixed booleans as text", () => {
    const bytes = _bytes(
      XLSX.utils.aoa_to_sheet([
        ["unsafe", "flag"],
        [9007199254740992, false],
        [null, "review"],
      ]),
    );
    const result = prepareXlsx({ bytes, maxPreviewRows: 200 });
    expect(
      result.columns.map((c) => {
        return c.column_type;
      }),
    ).toEqual(["DOUBLE", "VARCHAR"]);
    expect(result.previewRows[0]).toEqual({
      unsafe: 9007199254740992,
      flag: "false",
    });
  });

  it("promotes plain serials regardless of evidence order", () => {
    const serial = 46352.537541331018;
    const sheet = XLSX.utils.aoa_to_sheet([
      ["early", "late", "control", "day", "clock", "mixed", "invalid"],
      ...Array.from({ length: 202 }, () => {
        return [serial, serial, serial, 46027, 0.5, 46027, 60];
      }),
    ]);
    sheet.A2!.z = "yyyy-mm-dd hh:mm:ss";
    sheet.A94!.z = "yyyy-mm-dd hh:mm:ss";
    sheet.B93!.z = "yyyy-mm-dd hh:mm:ss";
    sheet.B94!.z = "yyyy-mm-dd hh:mm:ss";
    sheet.D202!.z = "yyyy-mm-dd";
    sheet.E2!.z = "hh:mm";
    sheet.F2!.z = "yyyy-mm-dd";
    sheet.F3!.z = "0.00%";
    sheet.G2!.z = "yyyy-mm-dd";
    const result = prepareXlsx({ bytes: _bytes(sheet), maxPreviewRows: 200 });
    expect(
      result.columns.map((c) => {
        return c.column_type;
      }),
    ).toEqual([
      "TIMESTAMP",
      "TIMESTAMP",
      "DOUBLE",
      "DATE",
      "DOUBLE",
      "VARCHAR",
      "VARCHAR",
    ]);
    expect(result.previewRows[0]).toEqual({
      early: "2026-11-26 12:54:03.571",
      late: "2026-11-26 12:54:03.571",
      control: serial,
      day: "2026-01-05",
      clock: 0.5,
      mixed: "2026-01-05",
      invalid: "60",
    });
    expect(result.previewRows[1]?.mixed).toBe("46027");
  });

  it("preserves native date literals and midnight timestamps", () => {
    const sheet = XLSX.utils.aoa_to_sheet([
      ["native", "day", "midnight"],
      [1, 1, 46027],
    ]);
    sheet.C2!.z = "yyyy-mm-dd hh:mm";
    const archive = unzipSync(new Uint8Array(_bytes(sheet)));
    const name = "xl/worksheets/sheet1.xml";
    const xml = strFromU8(archive[name]!);
    archive[name] = strToU8(
      xml
        .replace(
          /<c r="A2"[^>]*>.*?<\/c>/,
          '<c r="A2" t="d"><v>2026-03-08T02:30:00.125</v></c>',
        )
        .replace(
          /<c r="B2"[^>]*>.*?<\/c>/,
          '<c r="B2" t="d"><v>2026-01-05</v></c>',
        ),
    );
    const bytes = Uint8Array.from(zipSync(archive)).buffer;
    const result = prepareXlsx({ bytes, maxPreviewRows: 200 });
    expect(
      result.columns.map((c) => {
        return c.column_type;
      }),
    ).toEqual(["TIMESTAMP", "DATE", "TIMESTAMP"]);
    expect(result.previewRows[0]).toEqual({
      native: "2026-03-08 02:30:00.125",
      day: "2026-01-05",
      midnight: "2026-01-05 00:00:00.000",
    });
  });

  it("uses the 1904 calendar from workbook metadata", () => {
    const workbook = XLSX.utils.book_new();
    workbook.Workbook = { WBProps: { date1904: true } };
    const sheet = XLSX.utils.aoa_to_sheet([
      ["date", "timestamp"],
      [0, 60.5],
      [60, 0],
    ]);
    sheet.A2!.z = "yyyy-mm-dd";
    sheet.B2!.z = "yyyy-mm-dd";
    XLSX.utils.book_append_sheet(workbook, sheet, "North");
    const bytes = XLSX.write(workbook, { type: "array", bookType: "xlsx" });
    const result = prepareXlsx({ bytes, maxPreviewRows: 200 });
    expect(
      result.columns.map((c) => {
        return c.column_type;
      }),
    ).toEqual(["DATE", "TIMESTAMP"]);
    expect(result.previewRows).toEqual([
      { date: "1904-01-01", timestamp: "1904-03-01 12:00:00.000" },
      { date: "1904-03-01", timestamp: "1904-01-01 00:00:00.000" },
    ]);
  });
});
