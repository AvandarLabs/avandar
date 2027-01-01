/** What stands between the start and the end of a `<c>` element. */
export type Cell = {
  type?: string;
  /** An index in the workbook's `formats`, counted from 1. */
  style?: number;
  /** The XML in the cell. */
  content?: string;
  /** A text that goes to the workbook's shared texts. */
  shared?: string;
};

/** One sheet of a sample workbook. */
export type Sheet = {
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

/** A sample workbook, as the builder reads it. */
export type Workbook = {
  sheets: readonly Sheet[];
  /** A built-in format by its number, or a format of the workbook's own. */
  formats?: ReadonlyArray<number | string>;
  isDate1904?: boolean;
};

/** Makes `text` safe in XML content and attributes. */
export function escapeXml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll('"', "&quot;");
}

/** A cell that holds a number. */
export function makeNumberCell({
  value,
  style,
}: Readonly<{ value: number | string; style?: number }>): Cell {
  return { style, content: `<v>${value}</v>` };
}

/** A cell whose text is in the shared texts. */
export function makeTextCell(shared: string): Cell {
  return { type: "s", shared };
}

/** A cell with its text in it, as `xml` between `<is>` and `</is>`. */
export function makeInlineCell(xml: string): Cell {
  return { type: "inlineStr", content: `<is>${xml}</is>` };
}

/** A cell that holds TRUE or FALSE. */
export function makeBooleanCell(value: boolean): Cell {
  return { type: "b", content: `<v>${value ? 1 : 0}</v>` };
}

/** A cell that holds an Excel error code. */
export function makeErrorCell(code: string): Cell {
  return { type: "e", content: `<v>${code}</v>` };
}

/** A cell that holds a date written as ISO 8601. */
export function makeIsoDateCell({
  value,
  style,
}: Readonly<{ value: string; style?: number }>): Cell {
  return { type: "d", style, content: `<v>${value}</v>` };
}

/** A formula cell with its stored result. */
export function makeFormulaCell(
  options: Readonly<{
    formula: string;
    /** What Excel stored as the result. */
    result: string | number;
    type?: "b" | "e" | "str";
    style?: number;
  }>,
): Cell {
  return {
    type: options.type,
    style: options.style,
    content: `<f>${escapeXml(options.formula)}</f><v>${options.result}</v>`,
  };
}

/** A cell that has a format and no value. */
export function makeBlankCell(style: number): Cell {
  return { style };
}

/** A header row, where an empty text leaves the cell out. */
export function makeHeaderRow(
  ...names: readonly string[]
): Array<Cell | undefined> {
  return names.map((name) => {
    return name === "" ? undefined : makeTextCell(name);
  });
}
