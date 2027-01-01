/* oxlint-disable import/extensions -- Node needs source extensions. */
import {
  makeBlankCell,
  makeBooleanCell,
  makeErrorCell,
  makeHeaderRow,
  makeInlineCell,
  makeNumberCell,
  makeTextCell,
} from "./workbookCellUtils.ts";
import type { Workbook } from "./workbookCellUtils.ts";

const ISO_DATE = "yyyy\\-mm\\-dd";
const ISO_MOMENT = "yyyy\\-mm\\-dd\\ hh:mm:ss";
/** 5 January 2026 as a day of the 1900 system. */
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
            makeNumberCell({ value: 2026 }),
            makeNumberCell({ value: "2.50", style: 3 }),
            makeNumberCell({ value: JANUARY_5, style: 1 }),
            makeNumberCell({ value: JANUARY_5 + 0.25, style: 2 }),
            makeBooleanCell(true),
            makeErrorCell("#N/A"),
            makeTextCell(' say "hi" '),
            makeBlankCell(1),
          ],
          [
            ...Array.from({ length: 15 }, (_, index) => {
              return makeNumberCell({ value: index + 1 });
            }),
            undefined,
            makeNumberCell({ value: 17 }),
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
          [makeNumberCell({ value: 1 }), makeTextCell("Ana")],
          [undefined, makeTextCell("Luz")],
          [makeBlankCell(1), makeBlankCell(1)],
          [makeTextCell("a note below"), makeTextCell("the table")],
        ],
      },
      {
        name: "Missing row",
        rows: [
          makeHeaderRow("id"),
          [makeNumberCell({ value: 1 })],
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
          [
            undefined,
            undefined,
            makeNumberCell({ value: 1 }),
            makeNumberCell({ value: 2.5 }),
          ],
          [makeBlankCell(1), undefined, makeNumberCell({ value: 2 })],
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
          [makeNumberCell({ value: 1 }), undefined, makeTextCell("a")],
          [makeNumberCell({ value: 2 }), undefined, makeTextCell("b")],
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
        rows: [makeHeaderRow("id"), [makeNumberCell({ value: 1 })]],
      },
      {
        name: "Año 2026",
        rows: [
          makeHeaderRow("ciudad"),
          [makeTextCell("Łódź")],
          [makeTextCell("القاهرة 🦠")],
        ],
      },
      {
        name: "R&D <1>",
        rows: [makeHeaderRow("id"), [makeNumberCell({ value: 3 })]],
      },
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
          [makeNumberCell({ value: 1 })],
          [makeTextCell("")],
          [makeNumberCell({ value: 3 })],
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
            makeNumberCell({ value: 1 }),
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
          [makeNumberCell({ value: 1 }), makeInlineCell("<t>Ana</t>")],
          [makeInlineCell("<t></t>"), makeInlineCell("<t></t>")],
          [makeNumberCell({ value: 3 }), makeInlineCell("<t>Luz</t>")],
        ],
      },
    ],
  },
};
