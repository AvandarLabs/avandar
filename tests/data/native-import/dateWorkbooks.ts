/* oxlint-disable import/extensions -- Node needs source extensions. */
import {
  makeHeaderRow,
  makeIsoDateCell,
  makeNumberCell,
  makeTextCell,
} from "./workbookCells.ts";
import type { Workbook } from "./workbookCells.ts";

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
          makeHeaderRow("day", "moment", "typed"),
          [
            makeNumberCell(JUNE_21 - offset, 1),
            makeNumberCell(JUNE_21 + 0.5 - offset, 2),
            makeTextCell("21/06/2026"),
          ],
          // 29 February 2000, a quarter past midnight and 250 milliseconds.
          [
            makeNumberCell(36_585 - offset, 1),
            makeNumberCell(36_585 + 900.25 / 86_400 - offset, 2),
            makeTextCell("29/02/2000"),
          ],
        ],
      },
    ],
  };
}

/** The workbooks about days, times and number formats, by name. */
export const DATE_WORKBOOKS: Readonly<Record<string, Workbook>> = {
  "dates-1900": _makeDates(false),
  "dates-1904": _makeDates(true),
  "first-days-1900": {
    // Excel counts a 29 February 1900, which never was, as day 60.
    formats: [SHORT_DATE],
    sheets: [
      {
        name: "Dates",
        rows: [
          makeHeaderRow("days", "with_day_60", "only_day_60", "before_day_1"),
          [
            makeNumberCell(1, 1),
            makeNumberCell(59, 1),
            makeNumberCell(60, 1),
            makeNumberCell(0, 1),
          ],
          [
            makeNumberCell(59, 1),
            makeNumberCell(60, 1),
            makeNumberCell(60, 1),
            makeNumberCell(0.5, 1),
          ],
          [
            makeNumberCell(61, 1),
            makeNumberCell(61, 1),
            makeNumberCell(60, 1),
            makeNumberCell(0, 1),
          ],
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
          makeHeaderRow(
            "plain",
            "own_format",
            "late",
            "part_of_a_day",
            "general",
          ),
          [
            makeNumberCell(JANUARY_5, 1),
            makeNumberCell(JANUARY_5, 1),
            makeNumberCell(JANUARY_5),
            makeNumberCell(JANUARY_5, 1),
            makeNumberCell(JANUARY_5, 3),
          ],
          [
            makeNumberCell(JANUARY_5 + 1),
            makeNumberCell(12.5, 2),
            makeNumberCell(JANUARY_5 + 1),
            makeNumberCell(JANUARY_5 + 0.25),
            makeNumberCell(JANUARY_5 + 1, 1),
          ],
          [
            makeNumberCell(12),
            makeNumberCell(3, 2),
            makeNumberCell(JANUARY_5 + 2, 1),
            undefined,
            makeNumberCell(JANUARY_5 + 2, 3),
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
          makeHeaderRow(
            "clock",
            "duration",
            "seconds",
            "beside_text",
            "beside_day",
          ),
          [
            makeNumberCell(0.25, 1),
            makeNumberCell(1.5, 2),
            makeNumberCell(0.001, 3),
            makeNumberCell(0.25, 1),
            makeNumberCell(0.25, 1),
          ],
          [
            makeNumberCell(0.75, 1),
            makeNumberCell(JANUARY_5, 2),
            makeNumberCell(0.002, 3),
            makeTextCell("noon"),
            makeNumberCell(JANUARY_5, 4),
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
          makeHeaderRow(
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
            return makeNumberCell(JANUARY_5, index + 1);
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
          makeHeaderRow(
            "day",
            "midnight",
            "moment",
            "no_such_day",
            "with_format",
          ),
          [
            makeIsoDateCell("2026-01-05"),
            makeIsoDateCell("2026-01-05T00:00:00", 1),
            makeIsoDateCell("2026-01-05T06:00:00.123456"),
            makeIsoDateCell("2026-02-30"),
            makeIsoDateCell("2026-01-05", 2),
          ],
          [
            makeIsoDateCell("2024-02-29"),
            makeNumberCell(JANUARY_5 + 1, 1),
            makeIsoDateCell("2026-01-05T06:00:00+02:00"),
            makeIsoDateCell("2026-01-05T06:00:00.5Z"),
            makeIsoDateCell("2026-01-05T23:59:60"),
          ],
        ],
      },
    ],
  },
};
