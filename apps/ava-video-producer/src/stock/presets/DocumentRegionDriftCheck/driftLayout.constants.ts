import {
  CURRENT_PAGE_ORIGINS,
  SAVED_PAGE_BOUNDS,
} from "./DocumentPageGeometry.constants";

/** One of the two pages that are compared. */
export type Side = "saved" | "current";
/** One of the two things that are compared. */
export type RowName = "header" | "fingerprint";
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

/** Both sides, the saved one first. */
export const SIDES: readonly Side[] = ["saved", "current"];
/** Both rows from the top. */
export const ROWS: readonly RowName[] = ["header", "fingerprint"];
/** The left side of everything that belongs to a page. */
export const COLUMN_X: Record<Side, number> = {
  saved: SAVED_PAGE_BOUNDS.x,
  current: CURRENT_PAGE_ORIGINS.settled.x,
};
/** The width of everything over and under a page. */
export const COLUMN_WIDTH = 412;
/** The height of a figure as a share of its font size. */
const FIGURE_HEIGHT = 0.72;

/** The baseline that centers a line of text on a height. */
export function getCenteredBaseline({
  center,
  fontSize,
}: Readonly<{ center: number; fontSize: number }>): number {
  return center + (FIGURE_HEIGHT / 2) * fontSize;
}
