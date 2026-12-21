import { readFileSync } from "node:fs";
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
    expect(result.columns.map((c) => {return c.column_type})).toEqual([
      "DOUBLE",
      "VARCHAR",
    ]);
    expect(result.previewRows[0]).toEqual({
      unsafe: 9007199254740992,
      flag: "false",
    });
  });
});
