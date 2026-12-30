import type { Input } from "./PublicationSnapshotSlice.schema";

/** Where the rows of both tables start, so equal rows stand on one line. */
export const SNAPSHOT_TOP = 240;

/**
 * The tables, from their left edge to their right one, and the room between
 * two columns. In the source a line passes the rows below there.
 */
export const SNAPSHOT_TABLES = {
  /** The source, which goes on changing. */
  source: { left: 32, width: 416, gap: 10 },
  /** The published copy, inside its card. */
  result: { left: 504, width: 408, gap: 8 },
} as const;

/** One of the two tables. */
export type SnapshotSide = keyof typeof SNAPSHOT_TABLES;

/** The card around the published copy. */
export const SNAPSHOT_CARD = {
  /** Its left edge. */
  left: 492,
  /** Its upper edge. */
  top: 92,
  /** From its left edge to its right one. */
  width: 432,
  /** The least room between its edges and everything in it. */
  inset: 12,
} as const;

/** The room all rows of the largest table share, and the tallest row. */
const ROWS = { height: 288, most: 96 };

/** How tall a row is. Fewer rows are taller. */
export function getSnapshotRowHeight({ table }: Readonly<Input>): number {
  return Math.min(ROWS.most, ROWS.height / table.rows.length);
}

/** One column of a table with a number of columns. */
export function getSnapshotColumn({
  side,
  index,
  numColumns,
}: Readonly<{ side: SnapshotSide; index: number; numColumns: number }>): {
  left: number;
  width: number;
} {
  const { left, width: whole, gap } = SNAPSHOT_TABLES[side];
  const width = (whole - gap * (numColumns - 1)) / numColumns;
  return { left: left + index * (width + gap), width };
}

/** The room under the source table, for the line that passes there. */
const UNDER_TABLE = 16;
/** Halfway between the source table and the published card. */
const BETWEEN = 470;

/**
 * The way of one chosen row to its place in the copy: from its last chosen
 * cell between two columns down under the table, then up beside the card. It
 * never touches a cell that was not chosen.
 */
export function getSnapshotRoute({
  input,
  index,
}: Readonly<{ input: Input; index: number }>): Array<{ x: number; y: number }> {
  const { table, selection } = input;
  const rowHeight = getSnapshotRowHeight(input);
  const lastColumn = Math.max(
    ...table.columns.map(({ id }, columnIndex) => {
      return selection.columnIds.includes(id) ? columnIndex : 0;
    }),
  );
  const sourceRow = table.rows.findIndex(({ id }) => {
    return id === selection.rowIds[index];
  });
  const column = getSnapshotColumn({
    side: "source",
    index: lastColumn,
    numColumns: table.columns.length,
  });
  const right = column.left + column.width;
  const down = right + SNAPSHOT_TABLES.source.gap / 2;
  const from = SNAPSHOT_TOP + (sourceRow + 0.5) * rowHeight;
  const under = SNAPSHOT_TOP + table.rows.length * rowHeight + UNDER_TABLE;
  const to = SNAPSHOT_TOP + (index + 0.5) * rowHeight;
  return [
    { x: right, y: from },
    { x: down, y: from },
    { x: down, y: under },
    { x: BETWEEN, y: under },
    { x: BETWEEN, y: to },
    { x: SNAPSHOT_TABLES.result.left, y: to },
  ];
}
