import type { Input } from "./PdfGridReconstruction.schema";

/** A box in canvas units. */
export type Box = {
  /** Its left side. */
  x: number;
  /** Its top. */
  y: number;
  /** From its left side to its right one. */
  width: number;
  /** From its top to its bottom. */
  height: number;
};

/** The sheet the grid is found on. */
export const PAGE: Box = { x: 40, y: 192, width: 424, height: 372 };
/** The left side of the grid on the page, and of the table beside it. */
export const GRID_X: Record<"source" | "result", number> = {
  source: 52,
  result: 508,
};
/** The width of either of them. */
export const GRID_WIDTH = 400;
/** The heads of the columns, and where the first row begins under them. */
export const HEAD: Pick<Box, "y" | "height"> = { y: 210, height: 80 };
/** The height of every row under the heads. */
export const ROW_HEIGHT = 64;
/** From the side of a cell to its words. */
export const CELL_PADDING = 8;

/** The width every column of a grid has. */
export function getColumnWidth({ grid }: Input): number {
  return GRID_WIDTH / grid.columnLabels.length;
}

/** The top of a row, on the page and in the table. */
export function getRowY(rowIndex: number): number {
  return HEAD.y + HEAD.height + ROW_HEIGHT * rowIndex;
}
