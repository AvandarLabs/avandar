import { strToU8, zipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { readXlsxPackage } from "./readXlsxPackage";

const WORKSHEET_TYPE =
  "http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet";
const CHARTSHEET_TYPE =
  "http://schemas.openxmlformats.org/officeDocument/2006/relationships/chartsheet";

describe("readXlsxPackage", () => {
  it("reads sheet names and format codes containing unescaped >", () => {
    const bytes = zipSync({
      "xl/workbook.xml": strToU8(
        `<workbook><sheets><sheet name="Score > 5" sheetId="1" r:id="rId1"/><sheet name='A > B' sheetId='2' r:id='rId2'/></sheets></workbook>`,
      ),
      "xl/_rels/workbook.xml.rels": strToU8(
        `<Relationships><Relationship Id="rId1" Type="${WORKSHEET_TYPE}" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${WORKSHEET_TYPE}" Target="worksheets/sheet2.xml"/></Relationships>`,
      ),
      "xl/styles.xml": strToU8(
        '<styleSheet><numFmts><numFmt numFmtId="164" formatCode="[>0]yyyy-mm-dd"/></numFmts><cellXfs><xf numFmtId="0"/><xf numFmtId="164"/></cellXfs></styleSheet>',
      ),
    });

    expect(readXlsxPackage(bytes)).toEqual({
      sheets: [
        { name: "Score > 5", path: "xl/worksheets/sheet1.xml" },
        { name: "A > B", path: "xl/worksheets/sheet2.xml" },
      ],
      isDate1904: false,
      styleKinds: ["general", "date"],
    });
  });

  it("refuses invalid ZIPs and packages missing workbook or relationships", () => {
    expect(() => {
      readXlsxPackage(strToU8("not a zip"));
    }).toThrow(expect.objectContaining({ code: "not-a-workbook" }));

    expect(() => {
      readXlsxPackage(
        zipSync({
          "xl/_rels/workbook.xml.rels": strToU8("<Relationships/>"),
        }),
      );
    }).toThrow(expect.objectContaining({ code: "not-a-workbook" }));

    expect(() => {
      readXlsxPackage(
        zipSync({
          "xl/workbook.xml": strToU8("<workbook><sheets/></workbook>"),
        }),
      );
    }).toThrow(expect.objectContaining({ code: "not-a-workbook" }));
  });

  it("reads date1904, filters chart sheets, normalizes absolute paths, and isolates cellXfs", () => {
    const bytes = zipSync({
      "xl/workbook.xml": strToU8(
        '<workbook><workbookPr date1904="true"/><sheets><sheet name="Chart" sheetId="1" r:id="rId1"/><sheet name="Data" sheetId="2" r:id="rId2"/></sheets></workbook>',
      ),
      "xl/_rels/workbook.xml.rels": strToU8(
        `<Relationships><Relationship Id="rId1" Type="${CHARTSHEET_TYPE}" Target="chartsheets/sheet1.xml"/><Relationship Id="rId2" Type="${WORKSHEET_TYPE}" Target="/xl/worksheets/sheet2.xml"/></Relationships>`,
      ),
      "xl/styles.xml": strToU8(
        '<styleSheet><cellStyleXfs><xf numFmtId="14"/></cellStyleXfs><cellXfs><xf numFmtId="0"/><xf numFmtId="22"/></cellXfs></styleSheet>',
      ),
    });

    expect(readXlsxPackage(bytes)).toEqual({
      sheets: [{ name: "Data", path: "xl/worksheets/sheet2.xml" }],
      isDate1904: true,
      styleKinds: ["general", "timestamp"],
    });

    const withoutStyles = zipSync({
      "xl/workbook.xml": strToU8(
        '<workbook><workbookPr date1904="1"/><sheets/></workbook>',
      ),
      "xl/_rels/workbook.xml.rels": strToU8("<Relationships/>"),
    });
    expect(readXlsxPackage(withoutStyles)).toEqual({
      sheets: [],
      isDate1904: true,
      styleKinds: [],
    });
  });

  it("decodes XML entities safely without throwing on invalid code points or prototype names", () => {
    const bytes = zipSync({
      "xl/workbook.xml": strToU8(
        '<workbook><sheets><sheet name="R&amp;D &#65; &#x20AC; &#99999999; &#x110000; &toString; &constructor;" sheetId="1" r:id="rId1"/></sheets></workbook>',
      ),
      "xl/_rels/workbook.xml.rels": strToU8(
        `<Relationships><Relationship Id="rId1" Type="${WORKSHEET_TYPE}" Target="worksheets/sheet1.xml"/></Relationships>`,
      ),
    });

    expect(readXlsxPackage(bytes).sheets).toEqual([
      {
        name: "R&D A € &#99999999; &#x110000; &toString; &constructor;",
        path: "xl/worksheets/sheet1.xml",
      },
    ]);
  });
});
