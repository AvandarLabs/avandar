/* oxlint-disable import/extensions -- Node needs source extensions. */
import {
  makeBlankCell,
  makeBooleanCell,
  makeErrorCell,
  makeFormulaCell,
  makeHeaderRow,
  makeNumberCell,
  makeTextCell,
} from "./workbookCellUtils.ts";
import type { Workbook } from "./workbookCellUtils.ts";

const ISO_DATE = "yyyy\\-mm\\-dd";
const ISO_MOMENT = "yyyy\\-mm\\-dd\\ hh:mm:ss";
/** 5 January 2026 as a day of the 1900 system. */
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
          [makeNumberCell({ value: "2.50", style: 1 })],
          [makeNumberCell({ value: JANUARY_5, style: 2 })],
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
            makeNumberCell({ value: JANUARY_5, style: 1 }),
            makeNumberCell({ value: JANUARY_5 + 0.25, style: 2 }),
            makeNumberCell({ value: 1 }),
          ],
          [
            makeNumberCell({ value: 1 }),
            undefined,
            makeTextCell("yes"),
            makeNumberCell({ value: JANUARY_5 + 0.25, style: 2 }),
            makeTextCell("unknown"),
            makeNumberCell({ value: 2.5 }),
            makeBlankCell(1),
          ],
          [
            makeBooleanCell(false),
            makeBooleanCell(false),
            undefined,
            makeNumberCell({ value: JANUARY_5 + 0.5, style: 1 }),
            makeNumberCell({ value: JANUARY_5, style: 1 }),
            makeNumberCell({ value: 3 }),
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
            makeNumberCell({ value: 7 }),
            makeFormulaCell({ formula: "1>2", result: 0, type: "b" }),
            makeNumberCell({ value: 4 }),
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
          [makeNumberCell({ value: 1.5 })],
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
            makeNumberCell({ value: "9007199254740991" }),
            makeNumberCell({ value: "123456789012345678" }),
            makeNumberCell({ value: "-9007199254740992" }),
            makeTextCell("0012"),
          ],
          [
            makeNumberCell({ value: "-9007199254740991" }),
            makeNumberCell({ value: 5 }),
            makeNumberCell({ value: -1 }),
            makeNumberCell({ value: "123456789012345678" }),
          ],
          [
            makeNumberCell({ value: 0 }),
            makeNumberCell({ value: "1E+20" }),
            makeNumberCell({ value: 0 }),
            makeNumberCell({ value: "1E+20" }),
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
          ...(
            [
              ["250.0", "0.1"],
              ["1E3", "1E-7"],
              ["-4", "-33.93911"],
              ["0", "1.7976931348623157E+308"],
              ["2E+15", "67.709953000000004"],
              ["7", "0.30000000000000004"],
              ["100000", "1234567890123456.7"],
            ] as const
          ).map(([whole, decimal]) => {
            return [
              makeNumberCell({ value: whole }),
              makeNumberCell({ value: decimal }),
              makeNumberCell({ value: decimal }),
            ];
          }),
          [
            makeNumberCell({ value: 1 }),
            makeNumberCell({ value: 1 }),
            makeTextCell("text"),
          ],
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
            makeNumberCell({ value: 12 }),
            makeNumberCell({ value: 501, style: 2 }),
            makeNumberCell({ value: "12.50", style: 1 }),
          ],
          [
            makeTextCell("0012"),
            makeNumberCell({ value: 10_001, style: 2 }),
            makeNumberCell({ value: 3, style: 1 }),
          ],
          [
            makeNumberCell({ value: "12.50", style: 1 }),
            makeNumberCell({ value: 2134, style: 2 }),
            makeNumberCell({ value: 4 }),
          ],
          [
            makeTextCell("12.50"),
            makeNumberCell({ value: 94_110, style: 2 }),
            makeNumberCell({ value: 5 }),
          ],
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
            makeNumberCell({ value: 1 }),
            makeNumberCell({ value: 1 }),
            makeNumberCell({ value: 1 }),
            makeNumberCell({ value: 1 }),
          ],
          [
            makeErrorCell("#SPILL!"),
            makeErrorCell("#GETTING_DATA"),
            makeNumberCell({ value: "NaN" }),
            makeNumberCell({ value: "1e999" }),
          ],
        ],
      },
    ],
  },
};
