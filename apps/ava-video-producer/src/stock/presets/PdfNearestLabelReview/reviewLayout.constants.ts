import type { FitTextSize } from "../../primitives/FitText/wrapTextToLines";

/** A place in canvas units, or on the page before `getPagePoint`. */
export type Point = {
  /** From the left. */
  x: number;
  /** From the top. */
  y: number;
};

/** A box in canvas units. */
export type Box = Point & {
  /** From its left side to its right one. */
  width: number;
  /** From its top to its bottom. */
  height: number;
};

/** The schematic page. */
export const PAGE: Box = { x: 60, y: 170, width: 400, height: 300 };
/** The cards of the two names, the panel of the result and what joins them. */
export const COLUMN: Pick<Box, "x" | "width"> = { x: 492, width: 408 };
/** The panel of the result. */
export const PANEL: Box = { ...COLUMN, y: 436, height: 150 };
/** The radius of a key: the number a name has on the page and on its card. */
export const KEY_RADIUS = 12;
/** The radius of the ring around the place of a name. */
export const RING_RADIUS = 7;

/** The first card, and from one card to the next. */
const CARD = { y: 170, height: 92, step: 102 };
/** Figures are this much of their size high. */
const FIGURE_HEIGHT = 0.72;

/** The card of a name. */
export function getCardBox(index: number): Box {
  return { ...COLUMN, y: CARD.y + CARD.step * index, height: CARD.height };
}

/** Where an authored position lies on the page. */
export function getPagePoint({ x, y }: Readonly<Point>): Point {
  return { x: 100 + x * 3, y: PAGE.y + y * 3 };
}

/** The baseline that centers a line of figures on a height. */
export function getCenteredBaseline({
  center,
  fontSize,
}: Readonly<{ center: number; fontSize: FitTextSize }>): number {
  return center + (FIGURE_HEIGHT / 2) * fontSize;
}
