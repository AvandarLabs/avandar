import { writeFileSync } from "node:fs";
import path from "node:path";
import { strToU8, zipSync } from "fflate";
import type { Zippable } from "fflate";

const MAIN = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
const RELATIONSHIPS =
  "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const PACKAGE = "http://schemas.openxmlformats.org/package/2006";
const CONTENT_TYPES =
  "application/vnd.openxmlformats-officedocument.spreadsheetml";

/**
 * Makes the bytes of a workbook the same on every run. A ZIP file keeps the
 * local time without its zone.
 */
const FILE_DATE = new Date(2026, 0, 1);

/** The number of a workbook's first own number format. */
const FIRST_OWN_FORMAT = 164;

/** Built-in formats of Excel, by the number that a file has for them. */
const SHORT_DATE = 14;
const CLOCK = 20;

const ISO_DATE = "yyyy\\-mm\\-dd";
const ISO_MOMENT = "yyyy\\-mm\\-dd\\ hh:mm:ss";

/** 21 June 2026 and 5 January 2026 as days of the 1900 system. */
const JUNE_21 = 46_194;
const JANUARY_5 = 46_027;

/** How much further a day is in the 1900 system than in the 1904 system. */
const DAYS_BETWEEN_SYSTEMS = 1462;

/** What stands between the start and the end of a `<c>` element. */
type Cell = {
  type?: string;
  /** An index in the workbook's `formats`, counted from 1. */
  style?: number;
  /** The XML in the cell. */
  content?: string;
  /** A text that goes to the workbook's shared texts. */
  shared?: string;
};

type Sheet = {
  name: string;
  isHidden?: boolean;
  /**
   * The rows from the first one on. `undefined` leaves a cell out, and a row
   * without cells is left out as a whole.
   */
  rows: ReadonlyArray<ReadonlyArray<Cell | undefined>>;
  /** Where the first cell of the first row is, counted from 1. */
  start?: { row: number; column: number };
};

type Workbook = {
  sheets: readonly Sheet[];
  /** A built-in format by its number, or a format of the workbook's own. */
  formats?: ReadonlyArray<number | string>;
  isDate1904?: boolean;
};

function _escapeXml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll('"', "&quot;");
}

function _number(value: number | string, style?: number): Cell {
  return { style, content: `<v>${value}</v>` };
}

function _text(shared: string): Cell {
  return { type: "s", shared };
}

/** A cell with its text in it, as `xml` between `<is>` and `</is>`. */
function _inline(xml: string): Cell {
  return { type: "inlineStr", content: `<is>${xml}</is>` };
}

function _boolean(value: boolean): Cell {
  return { type: "b", content: `<v>${value ? 1 : 0}</v>` };
}

function _error(code: string): Cell {
  return { type: "e", content: `<v>${code}</v>` };
}

function _isoDate(value: string, style?: number): Cell {
  return { type: "d", style, content: `<v>${value}</v>` };
}

function _formula(options: {
  formula: string;
  /** What Excel stored as the result. */
  result: string | number;
  type?: "b" | "e" | "str";
  style?: number;
}): Cell {
  return {
    type: options.type,
    style: options.style,
    content: `<f>${_escapeXml(options.formula)}</f><v>${options.result}</v>`,
  };
}

/** A cell that has a format and no value. */
function _blank(style: number): Cell {
  return { style };
}

/** A header row, where an empty text leaves the cell out. */
function _header(...names: readonly string[]): Array<Cell | undefined> {
  return names.map((name) => {
    return name === "" ? undefined : _text(name);
  });
}

function _getColumnLetters(column: number): string {
  const last = String.fromCharCode(65 + ((column - 1) % 26));
  const rest = Math.floor((column - 1) / 26);
  return rest > 0 ? _getColumnLetters(rest) + last : last;
}

function _makeSheetXml(options: {
  sheet: Sheet;
  /** The shared texts so far. New ones are added. */
  sharedTexts: string[];
}): string {
  const { sheet, sharedTexts } = options;
  const { row: firstRow, column: firstColumn } = sheet.start ?? {
    row: 1,
    column: 1,
  };
  const rows = sheet.rows.map((cells, rowIndex) => {
    const row = firstRow + rowIndex;
    const xml = cells.map((cell, columnIndex) => {
      if (cell === undefined) {
        return "";
      }
      const reference = `${_getColumnLetters(firstColumn + columnIndex)}${row}`;
      const attributes = [
        `r="${reference}"`,
        ...(cell.style === undefined ? [] : [`s="${cell.style}"`]),
        ...(cell.type === undefined ? [] : [`t="${cell.type}"`]),
      ].join(" ");
      const content =
        cell.shared === undefined
          ? cell.content
          : `<v>${sharedTexts.push(cell.shared) - 1}</v>`;
      return content === undefined
        ? `<c ${attributes}/>`
        : `<c ${attributes}>${content}</c>`;
    });
    return cells.length === 0 ? "" : `<row r="${row}">${xml.join("")}</row>`;
  });
  return `<worksheet xmlns="${MAIN}"><sheetData>${rows.join("")}</sheetData></worksheet>`;
}

function _makeStylesXml(formats: ReadonlyArray<number | string>): string {
  const ownFormats = formats.flatMap((format, index) => {
    return typeof format === "string"
      ? [
          `<numFmt numFmtId="${FIRST_OWN_FORMAT + index}" formatCode="${_escapeXml(format)}"/>`,
        ]
      : [];
  });
  const styles = [0, ...formats].map((format, index) => {
    const id =
      typeof format === "string" ? FIRST_OWN_FORMAT + index - 1 : format;
    return `<xf numFmtId="${id}" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>`;
  });
  return [
    `<styleSheet xmlns="${MAIN}">`,
    ownFormats.length === 0
      ? ""
      : `<numFmts count="${ownFormats.length}">${ownFormats.join("")}</numFmts>`,
    `<fonts count="1"><font><sz val="11"/><name val="Calibri"/></font></fonts>`,
    `<fills count="1"><fill><patternFill patternType="none"/></fill></fills>`,
    `<borders count="1"><border/></borders>`,
    `<cellStyleXfs count="1"><xf numFmtId="0"/></cellStyleXfs>`,
    `<cellXfs count="${styles.length}">${styles.join("")}</cellXfs>`,
    `</styleSheet>`,
  ].join("");
}

function _makeWorkbookXml(workbook: Workbook): string {
  const sheets = workbook.sheets.map((sheet, index) => {
    const state = sheet.isHidden ? ' state="hidden"' : "";
    return `<sheet name="${_escapeXml(sheet.name)}" sheetId="${index + 1}"${state} r:id="rId${index + 1}"/>`;
  });
  const dateSystem = workbook.isDate1904 ? ' date1904="1"' : "";
  return `<workbook xmlns="${MAIN}" xmlns:r="${RELATIONSHIPS}"><workbookPr${dateSystem}/><sheets>${sheets.join("")}</sheets></workbook>`;
}

/**
 * Builds a workbook from the XML of its cells, so a sample has exactly what it
 * is about. SheetJS leaves out number formats and the date system.
 */
function _makeWorkbookBytes(workbook: Workbook): Uint8Array {
  const sharedTexts: string[] = [];
  const sheets = workbook.sheets.map((sheet, index) => {
    return {
      path: `worksheets/sheet${index + 1}.xml`,
      xml: _makeSheetXml({ sheet, sharedTexts }),
    };
  });
  const relationships = [
    ...sheets.map((sheet) => {
      return { type: "worksheet", target: sheet.path };
    }),
    { type: "styles", target: "styles.xml" },
    { type: "sharedStrings", target: "sharedStrings.xml" },
  ].map(({ type, target }, index) => {
    return `<Relationship Id="rId${index + 1}" Type="${RELATIONSHIPS}/${type}" Target="${target}"/>`;
  });
  const contentTypes = [
    { path: "workbook.xml", type: "sheet.main" },
    { path: "styles.xml", type: "styles" },
    { path: "sharedStrings.xml", type: "sharedStrings" },
    ...sheets.map((sheet) => {
      return { path: sheet.path, type: "worksheet" };
    }),
  ].map((part) => {
    return `<Override PartName="/xl/${part.path}" ContentType="${CONTENT_TYPES}.${part.type}+xml"/>`;
  });
  const texts = sharedTexts.map((text) => {
    return `<si><t xml:space="preserve">${_escapeXml(text)}</t></si>`;
  });
  const parts: Record<string, string> = {
    "[Content_Types].xml": `<Types xmlns="${PACKAGE}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>${contentTypes.join("")}</Types>`,
    "_rels/.rels": `<Relationships xmlns="${PACKAGE}/relationships"><Relationship Id="rId1" Type="${RELATIONSHIPS}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    "xl/workbook.xml": _makeWorkbookXml(workbook),
    "xl/_rels/workbook.xml.rels": `<Relationships xmlns="${PACKAGE}/relationships">${relationships.join("")}</Relationships>`,
    "xl/styles.xml": _makeStylesXml(workbook.formats ?? []),
    "xl/sharedStrings.xml": `<sst xmlns="${MAIN}" count="${texts.length}" uniqueCount="${texts.length}">${texts.join("")}</sst>`,
    ...Object.fromEntries(
      sheets.map((sheet) => {
        return [`xl/${sheet.path}`, sheet.xml];
      }),
    ),
  };
  const files: Zippable = Object.fromEntries(
    Object.entries(parts).map(([name, xml]) => {
      return [
        name,
        strToU8(`<?xml version="1.0" encoding="UTF-8"?>\n${xml}`),
      ];
    }),
  );
  return zipSync(files, { mtime: FILE_DATE });
}

/** The same days and moments in one of the two date systems of Excel. */
function _makeDates(isDate1904: boolean): Workbook {
  const offset = isDate1904 ? DAYS_BETWEEN_SYSTEMS : 0;
  return {
    isDate1904,
    formats: [SHORT_DATE, ISO_MOMENT],
    sheets: [
      {
        name: "Dates",
        rows: [
          _header("day", "moment", "typed"),
          [
            _number(JUNE_21 - offset, 1),
            _number(JUNE_21 + 0.5 - offset, 2),
            _text("21/06/2026"),
          ],
          // 29 February 2000, a quarter past midnight and 250 milliseconds.
          [
            _number(36_585 - offset, 1),
            _number(36_585 + 900.25 / 86_400 - offset, 2),
            _text("29/02/2000"),
          ],
        ],
      },
    ],
  };
}

/** The workbooks of this folder by name. */
const WORKBOOKS: Readonly<Record<string, Workbook>> = {
  "dates-1900": _makeDates(false),
  "dates-1904": _makeDates(true),
  "first-days-1900": {
    // Excel counts a 29 February 1900, which never was, as day 60.
    formats: [SHORT_DATE],
    sheets: [
      {
        name: "Dates",
        rows: [
          _header("days", "with_day_60", "only_day_60", "before_day_1"),
          [_number(1, 1), _number(59, 1), _number(60, 1), _number(0, 1)],
          [_number(59, 1), _number(60, 1), _number(60, 1), _number(0.5, 1)],
          [_number(61, 1), _number(61, 1), _number(60, 1), _number(0, 1)],
        ],
      },
    ],
  },
  "mixed-codes": {
    formats: ["0.00", ISO_DATE],
    sheets: [
      {
        name: "Codes",
        rows: [
          _header("code"),
          [_text("0012")],
          [_number("2.50", 1)],
          [_number(JANUARY_5, 2)],
        ],
      },
    ],
  },
  "mixed-columns": {
    formats: [ISO_DATE, ISO_MOMENT],
    sheets: [
      {
        name: "Mixed",
        rows: [
          _header(
            "true_and_number",
            "true_and_gap",
            "true_and_text",
            "day_and_moment",
            "text_and_moment",
            "whole_and_part",
            "nothing",
          ),
          [
            _boolean(true),
            _boolean(true),
            _boolean(false),
            _number(JANUARY_5, 1),
            _number(JANUARY_5 + 0.25, 2),
            _number(1),
          ],
          [
            _number(1),
            undefined,
            _text("yes"),
            _number(JANUARY_5 + 0.25, 2),
            _text("unknown"),
            _number(2.5),
            _blank(1),
          ],
          [
            _boolean(false),
            _boolean(false),
            undefined,
            _number(JANUARY_5 + 0.5, 1),
            _number(JANUARY_5, 1),
            _number(3),
          ],
        ],
      },
    ],
  },
  formulas: {
    formats: [ISO_DATE],
    sheets: [
      {
        name: "Results",
        rows: [
          _header("sum", "label", "empty", "is_open", "failed", "day"),
          [
            _formula({ formula: "1+1", result: 2 }),
            _formula({ formula: '"0"&"7"', result: "07", type: "str" }),
            _formula({ formula: '""', result: "", type: "str" }),
            _formula({ formula: "1<2", result: 1, type: "b" }),
            _formula({ formula: "1/0", result: "#DIV/0!", type: "e" }),
            _formula({ formula: "A9", result: JANUARY_5, style: 1 }),
          ],
          [
            _formula({ formula: "1+2", result: 3 }),
            _formula({ formula: '"a&b"', result: "a&amp;b", type: "str" }),
            _number(7),
            _formula({ formula: "1>2", result: 0, type: "b" }),
            _number(4),
            _formula({ formula: "A10", result: JANUARY_5 + 1, style: 1 }),
          ],
        ],
      },
    ],
  },
  errors: {
    sheets: [
      {
        name: "Errors",
        rows: [
          _header("rate"),
          [_number(1.5)],
          ...[
            "#DIV/0!",
            "#N/A",
            "#NAME?",
            "#NULL!",
            "#NUM!",
            "#REF!",
            "#VALUE!",
          ].map((code) => {
            return [_error(code)];
          }),
        ],
      },
    ],
  },
  headers: {
    formats: [ISO_DATE, ISO_MOMENT, "0.00"],
    sheets: [
      {
        name: "Headers",
        rows: [
          [
            _text("id"),
            undefined,
            _text("ID"),
            _text("id_2"),
            _text("column_2"),
            _text("Niños"),
            _text("NIÑOS"),
            _number(2026),
            _number("2.50", 3),
            _number(JANUARY_5, 1),
            _number(JANUARY_5 + 0.25, 2),
            _boolean(true),
            _error("#N/A"),
            _text(' say "hi" '),
            _blank(1),
          ],
          [
            ...Array.from({ length: 15 }, (_, index) => {
              return _number(index + 1);
            }),
            undefined,
            _number(17),
          ],
        ],
      },
    ],
  },
  "blank-row": {
    formats: [ISO_DATE],
    sheets: [
      {
        name: "Two tables",
        rows: [
          _header("id", "name"),
          [_number(1), _text("Ana")],
          [undefined, _text("Luz")],
          [_blank(1), _blank(1)],
          [_text("a note below"), _text("the table")],
        ],
      },
      {
        name: "Missing row",
        rows: [_header("id"), [_number(1)], [], [_text("a note")]],
      },
    ],
  },
  "long-numbers": {
    sheets: [
      {
        name: "Numbers",
        rows: [
          _header("safe", "too_long", "negative", "beside_text"),
          [
            _number("9007199254740991"),
            _number("123456789012345678"),
            _number("-9007199254740992"),
            _text("0012"),
          ],
          [
            _number("-9007199254740991"),
            _number(5),
            _number(-1),
            _number("123456789012345678"),
          ],
          [_number(0), _number("1E+20"), _number(0), _number("1E+20")],
        ],
      },
    ],
  },
  "number-forms": {
    sheets: [
      {
        name: "Forms",
        rows: [
          _header("whole", "decimal", "beside_text"),
          ...[
            ["250.0", "0.1"],
            ["1E3", "1E-7"],
            ["-4", "-33.93911"],
            ["0", "1.7976931348623157E+308"],
            ["2E+15", "67.709953000000004"],
            ["7", "0.30000000000000004"],
            ["100000", "1234567890123456.7"],
          ].map(([whole, decimal]) => {
            return [_number(whole!), _number(decimal!), _number(decimal!)];
          }),
          [_number(1), _number(1), _text("text")],
        ],
      },
    ],
  },
  "codes-beside-numbers": {
    formats: ["0.00", "00000"],
    sheets: [
      {
        name: "Codes",
        rows: [
          _header("code", "zip", "amount"),
          [_number(12), _number(501, 2), _number("12.50", 1)],
          [_text("0012"), _number(10_001, 2), _number(3, 1)],
          [_number("12.50", 1), _number(2134, 2), _number(4)],
          [_text("12.50"), _number(94_110, 2), _number(5)],
        ],
      },
    ],
  },
  "dates-beside-numbers": {
    formats: [ISO_DATE, "0.00", "General"],
    sheets: [
      {
        name: "Dates",
        rows: [
          _header("plain", "own_format", "late", "part_of_a_day", "general"),
          [
            _number(JANUARY_5, 1),
            _number(JANUARY_5, 1),
            _number(JANUARY_5),
            _number(JANUARY_5, 1),
            _number(JANUARY_5, 3),
          ],
          [
            _number(JANUARY_5 + 1),
            _number(12.5, 2),
            _number(JANUARY_5 + 1),
            _number(JANUARY_5 + 0.25),
            _number(JANUARY_5 + 1, 1),
          ],
          [
            _number(12),
            _number(3, 2),
            _number(JANUARY_5 + 2, 1),
            undefined,
            _number(JANUARY_5 + 2, 3),
          ],
        ],
      },
    ],
  },
  times: {
    formats: [CLOCK, "[h]:mm", "mm:ss.0", ISO_DATE],
    sheets: [
      {
        name: "Times",
        rows: [
          _header("clock", "duration", "seconds", "beside_text", "beside_day"),
          [
            _number(0.25, 1),
            _number(1.5, 2),
            _number(0.001, 3),
            _number(0.25, 1),
            _number(0.25, 1),
          ],
          [
            _number(0.75, 1),
            _number(JANUARY_5, 2),
            _number(0.002, 3),
            _text("noon"),
            _number(JANUARY_5, 4),
          ],
        ],
      },
    ],
  },
  "number-formats": {
    formats: [
      '"day" 0',
      "0.0\\d",
      "[Red]0",
      "_(* #,##0_);_(* (#,##0)",
      "[$-409]d\\-mmm\\-yy;@",
      "dd/mm/yyyy h:mm AM/PM",
      "0;dd/mm/yyyy",
      17,
      22,
      27,
      45,
      49,
    ],
    sheets: [
      {
        name: "Formats",
        rows: [
          _header(
            "quoted",
            "escaped",
            "color",
            "padded",
            "region",
            "half_days",
            "second_part",
            "built_in_17",
            "built_in_22",
            "built_in_27",
            "built_in_45",
            "built_in_49",
          ),
          Array.from({ length: 12 }, (_, index) => {
            return _number(JANUARY_5, index + 1);
          }),
        ],
      },
    ],
  },
  "iso-dates": {
    formats: [ISO_DATE, ISO_MOMENT],
    sheets: [
      {
        name: "ISO",
        rows: [
          _header("day", "midnight", "moment", "no_such_day", "with_format"),
          [
            _isoDate("2026-01-05"),
            _isoDate("2026-01-05T00:00:00", 1),
            _isoDate("2026-01-05T06:00:00.123456"),
            _isoDate("2026-02-30"),
            _isoDate("2026-01-05", 2),
          ],
          [
            _isoDate("2024-02-29"),
            _number(JANUARY_5 + 1, 1),
            _isoDate("2026-01-05T06:00:00+02:00"),
            _isoDate("2026-01-05T06:00:00.5Z"),
            _isoDate("2026-01-05T23:59:60"),
          ],
        ],
      },
    ],
  },
  "starts-at-c4": {
    formats: [ISO_DATE],
    sheets: [
      {
        name: "Report",
        start: { row: 2, column: 1 },
        rows: [
          [_blank(1), _blank(1)],
          [],
          [undefined, undefined, ..._header("cases", "rate")],
          [undefined, undefined, _number(1), _number(2.5)],
          [_blank(1), undefined, _number(2)],
        ],
      },
    ],
  },
  "no-header": {
    sheets: [
      {
        name: "Rows",
        start: { row: 1, column: 26 },
        rows: [
          [_number(1), undefined, _text("a")],
          [_number(2), undefined, _text("b")],
        ],
      },
    ],
  },
  "only-header": {
    sheets: [
      { name: "Header", rows: [_header("id", "name")] },
      { name: "Nothing", rows: [] },
    ],
  },
  "sheet-names": {
    sheets: [
      {
        name: "Oculta",
        isHidden: true,
        rows: [_header("id"), [_number(1)]],
      },
      {
        name: "Año 2026",
        rows: [_header("ciudad"), [_text("Łódź")], [_text("القاهرة 🦠")]],
      },
      { name: "R&D <1>", rows: [_header("id"), [_number(3)]] },
    ],
  },
  "text-forms": {
    sheets: [
      {
        name: "Texts",
        rows: [
          _header("text"),
          [_text("two\nlines")],
          [_text("  kept  ")],
          [_inline("<t>inline &amp; short</t>")],
          [
            _inline(
              `<r><t xml:space="preserve">two </t></r><r><rPr><b/></rPr><t>runs</t></r>`,
            ),
          ],
          [_text("return_x000D_here")],
        ],
      },
    ],
  },
  "empty-texts": {
    sheets: [
      {
        name: "Texts",
        rows: [
          _header("text"),
          [_number(1)],
          [_text("")],
          [_number(3)],
        ],
      },
    ],
  },
  "unusual-texts": {
    sheets: [
      {
        name: "Texts",
        rows: [
          _header("escaped", "padded", "empty_inline"),
          [
            _text("_x0041_ and _x005F_x0041_"),
            _inline("<t> padded </t>"),
            _number(1),
          ],
          [_text("plain"), _inline("<t>plain</t>"), _inline("<t></t>")],
        ],
      },
    ],
  },
  "unusual-numbers": {
    sheets: [
      {
        name: "Numbers",
        rows: [
          _header("spill", "loading", "not_a_number", "endless"),
          [_number(1), _number(1), _number(1), _number(1)],
          [
            _error("#SPILL!"),
            _error("#GETTING_DATA"),
            _number("NaN"),
            _number("1e999"),
          ],
        ],
      },
    ],
  },
  "empty-inline-row": {
    sheets: [
      {
        name: "Texts",
        rows: [
          _header("id", "name"),
          [_number(1), _inline("<t>Ana</t>")],
          [_inline("<t></t>"), _inline("<t></t>")],
          [_number(3), _inline("<t>Luz</t>")],
        ],
      },
    ],
  },
};

/**
 * Writes the generated workbooks of this folder. Run it after changing a
 * sample, and then update `expected.json`, which the import tests read.
 */
export function makeTestWorkbookData(): void {
  Object.entries(WORKBOOKS).forEach(([name, workbook]) => {
    writeFileSync(
      path.join(import.meta.dirname, `${name}.xlsx`),
      _makeWorkbookBytes(workbook),
    );
  });
}

if (import.meta.main) {
  makeTestWorkbookData();
}
