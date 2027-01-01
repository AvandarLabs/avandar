/* oxlint-disable import/extensions -- Node needs source extensions. */
import {
  makeBlankCell,
  makeBooleanCell,
  makeErrorCell,
  makeFormulaCell,
  makeHeaderRow,
  makeNumberCell,
  makeTextCell,
} from "./workbookCells.ts";
import type { Workbook } from "./workbookCells.ts";

const ISO_DATE = "yyyy\\-mm\\-dd";
const ISO_MOMENT = "yyyy\\-mm\\-dd\\ hh:mm:ss";
/** 21 June 2026 and 5 January 2026 as days of the 1900 system. */
const JANUARY_5 = 46_027;

/** The workbooks about the types and values of cells, by name. */
export const VALUE_WORKBOOKS: Readonly<Record<string, Workbook>> = {
  "mixed-codes": {
    formats: ["0.00", ISO_DATE],
    sheets: [
      {
        name: "Codes",
        rows: [
          makeHeaderRow("code"),
          [makeTextCell("0012")],
          [makeNumberCell("2.50", 1)],
          [makeNumberCell(JANUARY_5, 2)],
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
          makeHeaderRow(
            "true_and_number",
            "true_and_gap",
            "true_and_text",
            "day_and_moment",
            "text_and_moment",
            "whole_and_part",
            "nothing",
          ),
          [
            makeBooleanCell(true),
            makeBooleanCell(true),
            makeBooleanCell(false),
            makeNumberCell(JANUARY_5, 1),
            makeNumberCell(JANUARY_5 + 0.25, 2),
            makeNumberCell(1),
          ],
          [
            makeNumberCell(1),
            undefined,
            makeTextCell("yes"),
            makeNumberCell(JANUARY_5 + 0.25, 2),
            makeTextCell("unknown"),
            makeNumberCell(2.5),
            makeBlankCell(1),
          ],
          [
            makeBooleanCell(false),
            makeBooleanCell(false),
            undefined,
            makeNumberCell(JANUARY_5 + 0.5, 1),
            makeNumberCell(JANUARY_5, 1),
            makeNumberCell(3),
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
          makeHeaderRow("sum", "label", "empty", "is_open", "failed", "day"),
          [
            makeFormulaCell({ formula: "1+1", result: 2 }),
            makeFormulaCell({ formula: '"0"&"7"', result: "07", type: "str" }),
            makeFormulaCell({ formula: '""', result: "", type: "str" }),
            makeFormulaCell({ formula: "1<2", result: 1, type: "b" }),
            makeFormulaCell({ formula: "1/0", result: "#DIV/0!", type: "e" }),
            makeFormulaCell({ formula: "A9", result: JANUARY_5, style: 1 }),
          ],
          [
            makeFormulaCell({ formula: "1+2", result: 3 }),
            makeFormulaCell({
              formula: '"a&b"',
              result: "a&amp;b",
              type: "str",
            }),
            makeNumberCell(7),
            makeFormulaCell({ formula: "1>2", result: 0, type: "b" }),
            makeNumberCell(4),
            makeFormulaCell({
              formula: "A10",
              result: JANUARY_5 + 1,
              style: 1,
            }),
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
          makeHeaderRow("rate"),
          [makeNumberCell(1.5)],
          ...[
            "#DIV/0!",
            "#N/A",
            "#NAME?",
            "#NULL!",
            "#NUM!",
            "#REF!",
            "#VALUE!",
          ].map((code) => {
            return [makeErrorCell(code)];
          }),
        ],
      },
    ],
  },
  "long-numbers": {
    sheets: [
      {
        name: "Numbers",
        rows: [
          makeHeaderRow("safe", "too_long", "negative", "beside_text"),
          [
            makeNumberCell("9007199254740991"),
            makeNumberCell("123456789012345678"),
            makeNumberCell("-9007199254740992"),
            makeTextCell("0012"),
          ],
          [
            makeNumberCell("-9007199254740991"),
            makeNumberCell(5),
            makeNumberCell(-1),
            makeNumberCell("123456789012345678"),
          ],
          [
            makeNumberCell(0),
            makeNumberCell("1E+20"),
            makeNumberCell(0),
            makeNumberCell("1E+20"),
          ],
        ],
      },
    ],
  },
  "number-forms": {
    sheets: [
      {
        name: "Forms",
        rows: [
          makeHeaderRow("whole", "decimal", "beside_text"),
          ...[
            ["250.0", "0.1"],
            ["1E3", "1E-7"],
            ["-4", "-33.93911"],
            ["0", "1.7976931348623157E+308"],
            ["2E+15", "67.709953000000004"],
            ["7", "0.30000000000000004"],
            ["100000", "1234567890123456.7"],
          ].map(([whole, decimal]) => {
            return [
              makeNumberCell(whole!),
              makeNumberCell(decimal!),
              makeNumberCell(decimal!),
            ];
          }),
          [makeNumberCell(1), makeNumberCell(1), makeTextCell("text")],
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
          makeHeaderRow("code", "zip", "amount"),
          [
            makeNumberCell(12),
            makeNumberCell(501, 2),
            makeNumberCell("12.50", 1),
          ],
          [
            makeTextCell("0012"),
            makeNumberCell(10_001, 2),
            makeNumberCell(3, 1),
          ],
          [
            makeNumberCell("12.50", 1),
            makeNumberCell(2134, 2),
            makeNumberCell(4),
          ],
          [makeTextCell("12.50"), makeNumberCell(94_110, 2), makeNumberCell(5)],
        ],
      },
    ],
  },
  "unusual-numbers": {
    sheets: [
      {
        name: "Numbers",
        rows: [
          makeHeaderRow("spill", "loading", "not_a_number", "endless"),
          [
            makeNumberCell(1),
            makeNumberCell(1),
            makeNumberCell(1),
            makeNumberCell(1),
          ],
          [
            makeErrorCell("#SPILL!"),
            makeErrorCell("#GETTING_DATA"),
            makeNumberCell("NaN"),
            makeNumberCell("1e999"),
          ],
        ],
      },
    ],
  },
};
