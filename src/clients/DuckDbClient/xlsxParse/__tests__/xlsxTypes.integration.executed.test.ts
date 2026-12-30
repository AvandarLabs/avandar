import { prop } from "@avandar/utils";
import { beforeAll, describe, expect, it } from "vitest";
import { startDuckDbWasm } from "../../../../../tests/integration/queries/startDuckDbWasm";
import { sniffXlsx } from "../sniffXlsx";
import {
  makeBooleanCell as bool,
  makeIsoDateCell as iso,
  makeNumberCell as num,
  makeRow,
  makeTextCell as text,
  makeWorkbookFile,
} from "./makeWorkbookFile";
import type { DuckDbWasm } from "../../../../../tests/integration/queries/startDuckDbWasm";

const ISO = "yyyy-mm-dd";
const CLOCKED = "yyyy-mm-dd hh:mm:ss";
type Case = {
  name: string;
  cells: string[];
  formats?: Array<number | string>;
  sharedStrings?: string[];
  isDate1904?: boolean;
  type: string;
  values: unknown[];
};

const CASES: Case[] = [
  {
    name: "whole numbers",
    cells: [num(1), num("250.0"), num("1E3")],
    type: "BIGINT",
    values: [1, 250, 1000],
  },
  {
    name: "a late decimal",
    cells: [num(2), num(2.5)],
    type: "DOUBLE",
    values: [2, 2.5],
  },
  {
    name: "integers past the safe range",
    cells: [num("9007199254740992"), num(1)],
    type: "DOUBLE",
    values: [9007199254740992, 1],
  },
  {
    name: "numbers beside text codes",
    cells: [num(5), text("250.00"), text("0012"), num("7.0"), num(2.5)],
    type: "VARCHAR",
    values: ["5", "250.00", "0012", "7", "2.5"],
  },
  {
    name: "a shared text code with a spaced type attribute",
    cells: [num(5), '<c t = "s"><v>0</v></c>'],
    sharedStrings: ["0012"],
    type: "VARCHAR",
    values: ["5", "0012"],
  },
  {
    name: "a date with a spaced style attribute",
    cells: ['<c s = "1"><v>46027</v></c>'],
    formats: [ISO],
    type: "DATE",
    values: ["2026-01-05"],
  },
  {
    name: "numbers with whitespace in closing tags",
    cells: ["<c><v>45</v ></c >", num(2.5)],
    type: "DOUBLE",
    values: [45, 2.5],
  },
  {
    name: "booleans with a gap",
    cells: [bool("1"), "<c/>", bool("0"), bool("true"), bool("false")],
    type: "BOOLEAN",
    values: [true, null, false, true, false],
  },
  {
    name: "booleans beside numbers",
    cells: [bool("1"), num(1)],
    type: "VARCHAR",
    values: ["true", "1"],
  },
  {
    name: "errors",
    cells: [num(1), '<c t="e"><v>#DIV/0!</v></c>'],
    type: "VARCHAR",
    values: ["1", "#DIV/0!"],
  },
  {
    name: "dates",
    cells: [num(46027, 1), num(1, 1), num(59, 1), num(61, 1)],
    formats: [ISO],
    type: "DATE",
    values: ["2026-01-05", "1900-01-01", "1900-02-28", "1900-03-01"],
  },
  {
    name: "unformatted numbers after a date",
    cells: [num(46027, 1), num(46028)],
    formats: [ISO],
    type: "DATE",
    values: ["2026-01-05", "2026-01-06"],
  },
  {
    name: "unformatted numbers before a date",
    cells: [num(46027), num(46028, 1)],
    formats: [ISO],
    type: "DATE",
    values: ["2026-01-05", "2026-01-06"],
  },
  {
    name: "a fraction among dates",
    cells: [num(46027, 1), num(46027.25)],
    formats: [ISO],
    type: "TIMESTAMP",
    values: ["2026-01-05 00:00:00.000", "2026-01-05 06:00:00.000"],
  },
  {
    name: "midnight timestamps",
    cells: [num(46027, 1), num(46028, 1)],
    formats: [CLOCKED],
    type: "TIMESTAMP",
    values: ["2026-01-05 00:00:00.000", "2026-01-06 00:00:00.000"],
  },
  {
    name: "milliseconds",
    cells: [num("46352.537541331018", 1), num("46027.999999999", 1)],
    formats: [CLOCKED],
    type: "TIMESTAMP",
    values: ["2026-11-26 12:54:03.571", "2026-01-06 00:00:00.000"],
  },
  {
    name: "dates beside formatted numbers",
    cells: [num(46027, 1), num(46027, 2), num(4, 2)],
    formats: [ISO, "0.00%"],
    type: "VARCHAR",
    values: ["2026-01-05", "46027", "4"],
  },
  {
    name: "dates beside text",
    cells: [num(46027, 1), text("unknown"), num("46027.25", 1), text("46027")],
    formats: [ISO],
    type: "VARCHAR",
    values: ["2026-01-05", "unknown", "2026-01-05 06:00:00.000", "46027"],
  },
  {
    name: "the day Excel invented",
    cells: [num(46027, 1), num(60, 1)],
    formats: [ISO],
    type: "VARCHAR",
    values: ["2026-01-05", "60"],
  },
  {
    name: "times of day",
    cells: [num(0.5, 1), num(0.75, 1)],
    formats: ["h:mm AM/PM"],
    type: "DOUBLE",
    values: [0.5, 0.75],
  },
  {
    name: "the 1904 system",
    cells: [num(0, 1), num(60, 1)],
    formats: [ISO],
    isDate1904: true,
    type: "DATE",
    values: ["1904-01-01", "1904-03-01"],
  },
  {
    name: "ISO dates",
    cells: [iso("2026-01-05"), iso("2026-01-06T00:00:00.000Z", 1)],
    formats: [ISO],
    type: "DATE",
    values: ["2026-01-05", "2026-01-06"],
  },
  {
    name: "ISO timestamps with an offset",
    cells: [iso("2026-03-08T02:30:00.125"), iso("2026-01-05T00:00:00+03:00")],
    type: "TIMESTAMP",
    values: ["2026-03-08 02:30:00.125", "2026-01-05 00:00:00.000"],
  },
  {
    name: "ISO dates beside serials",
    cells: [iso("2026-01-05"), num(46028, 1)],
    formats: [CLOCKED],
    type: "TIMESTAMP",
    values: ["2026-01-05 00:00:00.000", "2026-01-06 00:00:00.000"],
  },
  {
    name: "an impossible ISO date",
    cells: [iso("2026-13-45"), iso("2026-01-05")],
    type: "VARCHAR",
    values: ["2026-13-45", "2026-01-05"],
  },
  {
    name: "empty formula results",
    cells: [num(1), '<c t="str"><f>A1</f><v></v></c>', num(2)],
    type: "BIGINT",
    values: [1, null, 2],
  },
  {
    name: "bare inline stubs",
    cells: [num(1), '<c t="inlineStr"/>', num(2)],
    type: "BIGINT",
    values: [1, null, 2],
  },
  {
    name: "empty text",
    cells: [text("a"), text(""), text(" ")],
    type: "VARCHAR",
    values: ["a", "", " "],
  },
  {
    name: "escaped and encoded text",
    cells: [
      text("a_x000D_\nb"),
      '<c t="str"><f>1</f><v>caf&#233; &#128512; &amp;#128512;</v></c>',
    ],
    type: "VARCHAR",
    values: ["a\r\nb", "café 😀 &#128512;"],
  },
  {
    name: "non-decimal numeric literals and NBSP beside numbers",
    cells: [num("0x10"), num("0b10"), num("0o10"), num("\u00A042"), num(5)],
    type: "VARCHAR",
    values: ["0x10", "0b10", "0o10", "\u00A042", "5"],
  },
  {
    name: "valueless shared-string cells in a numeric column",
    cells: [
      num(1),
      '<c t="s"/>',
      '<c t="s"></c>',
      '<c t="s"><v/></c>',
      '<c t="s"><v></v></c>',
      '<c t="s"><v>   </v></c>',
      num(2),
    ],
    sharedStrings: ["SST_ZERO"],
    type: "BIGINT",
    values: [1, null, null, null, null, null, 2],
  },
  {
    name: "valueless shared-string cells in a pure-text column",
    cells: ['<c t="s"><v>1</v></c>', '<c t="s"/>', '<c t="s"><v/></c>'],
    sharedStrings: ["SST_ZERO", "real"],
    type: "VARCHAR",
    values: ["real", null, null],
  },
  {
    name: "valueless shared-string cells in a mixed-text column",
    cells: [num(1), '<c t="s"/>', '<c t="s"><v>1</v></c>'],
    sharedStrings: ["SST_ZERO", "real"],
    type: "VARCHAR",
    values: ["1", null, "real"],
  },
];

let wasm: DuckDbWasm;
beforeAll(async () => {
  wasm = await startDuckDbWasm();
}, 60_000);

describe("sniffXlsx column types", () => {
  it.each(CASES)("reads $name as $type", async (testCase) => {
    const rows = testCase.cells.map((cell) => {
      return makeRow(cell, text("x"));
    });
    const result = await sniffXlsx({
      client: wasm.client,
      file: makeWorkbookFile({
        sheets: { Data: rows.join("") },
        formats: testCase.formats,
        sharedStrings: testCase.sharedStrings,
        isDate1904: testCase.isDate1904,
      }),
      hasHeader: false,
      maxPreviewRows: 200,
    });
    expect(result.columns[0]?.column_type).toBe(testCase.type);
    expect(result.previewRows.map(prop("A"))).toEqual(testCase.values);
  });
});
