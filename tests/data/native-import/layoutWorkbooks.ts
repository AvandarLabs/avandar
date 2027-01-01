/* oxlint-disable import/extensions -- Node needs source extensions. */
import {
  makeBlankCell,
  makeBooleanCell,
  makeErrorCell,
  makeHeaderRow,
  makeInlineCell,
  makeNumberCell,
  makeTextCell,
} from "./workbookCells.ts";
import type { Workbook } from "./workbookCells.ts";

const ISO_DATE = "yyyy\\-mm\\-dd";
const ISO_MOMENT = "yyyy\\-mm\\-dd\\ hh:mm:ss";
/** 21 June 2026 and 5 January 2026 as days of the 1900 system. */
const JANUARY_5 = 46_027;

/** The workbooks about headers, sheets, rows and texts, by name. */
export const LAYOUT_WORKBOOKS: Readonly<Record<string, Workbook>> = {
  headers: {
    formats: [ISO_DATE, ISO_MOMENT, "0.00"],
    sheets: [
      {
        name: "Headers",
        rows: [
          [
            makeTextCell("id"),
            undefined,
            makeTextCell("ID"),
            makeTextCell("id_2"),
            makeTextCell("column_2"),
            makeTextCell("Niños"),
            makeTextCell("NIÑOS"),
            makeNumberCell(2026),
            makeNumberCell("2.50", 3),
            makeNumberCell(JANUARY_5, 1),
            makeNumberCell(JANUARY_5 + 0.25, 2),
            makeBooleanCell(true),
            makeErrorCell("#N/A"),
            makeTextCell(' say "hi" '),
            makeBlankCell(1),
          ],
          [
            ...Array.from({ length: 15 }, (_, index) => {
              return makeNumberCell(index + 1);
            }),
            undefined,
            makeNumberCell(17),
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
          makeHeaderRow("id", "name"),
          [makeNumberCell(1), makeTextCell("Ana")],
          [undefined, makeTextCell("Luz")],
          [makeBlankCell(1), makeBlankCell(1)],
          [makeTextCell("a note below"), makeTextCell("the table")],
        ],
      },
      {
        name: "Missing row",
        rows: [
          makeHeaderRow("id"),
          [makeNumberCell(1)],
          [],
          [makeTextCell("a note")],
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
          [makeBlankCell(1), makeBlankCell(1)],
          [],
          [undefined, undefined, ...makeHeaderRow("cases", "rate")],
          [undefined, undefined, makeNumberCell(1), makeNumberCell(2.5)],
          [makeBlankCell(1), undefined, makeNumberCell(2)],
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
          [makeNumberCell(1), undefined, makeTextCell("a")],
          [makeNumberCell(2), undefined, makeTextCell("b")],
        ],
      },
    ],
  },
  "only-header": {
    sheets: [
      { name: "Header", rows: [makeHeaderRow("id", "name")] },
      { name: "Nothing", rows: [] },
    ],
  },
  "sheet-names": {
    sheets: [
      {
        name: "Oculta",
        isHidden: true,
        rows: [makeHeaderRow("id"), [makeNumberCell(1)]],
      },
      {
        name: "Año 2026",
        rows: [
          makeHeaderRow("ciudad"),
          [makeTextCell("Łódź")],
          [makeTextCell("القاهرة 🦠")],
        ],
      },
      { name: "R&D <1>", rows: [makeHeaderRow("id"), [makeNumberCell(3)]] },
    ],
  },
  "text-forms": {
    sheets: [
      {
        name: "Texts",
        rows: [
          makeHeaderRow("text"),
          [makeTextCell("two\nlines")],
          [makeTextCell("  kept  ")],
          [makeInlineCell("<t>inline &amp; short</t>")],
          [
            makeInlineCell(
              `<r><t xml:space="preserve">two </t></r><r><rPr><b/></rPr><t>runs</t></r>`,
            ),
          ],
          [makeTextCell("return_x000D_here")],
        ],
      },
    ],
  },
  "empty-texts": {
    sheets: [
      {
        name: "Texts",
        rows: [
          makeHeaderRow("text"),
          [makeNumberCell(1)],
          [makeTextCell("")],
          [makeNumberCell(3)],
        ],
      },
    ],
  },
  "unusual-texts": {
    sheets: [
      {
        name: "Texts",
        rows: [
          makeHeaderRow("escaped", "padded", "empty_inline"),
          [
            makeTextCell("_x0041_ and _x005F_x0041_"),
            makeInlineCell("<t> padded </t>"),
            makeNumberCell(1),
          ],
          [
            makeTextCell("plain"),
            makeInlineCell("<t>plain</t>"),
            makeInlineCell("<t></t>"),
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
          makeHeaderRow("id", "name"),
          [makeNumberCell(1), makeInlineCell("<t>Ana</t>")],
          [makeInlineCell("<t></t>"), makeInlineCell("<t></t>")],
          [makeNumberCell(3), makeInlineCell("<t>Luz</t>")],
        ],
      },
    ],
  },
};
