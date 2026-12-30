import type { Box } from "../driftLayout.constants";

/** The room of a name. */
type NameRoom = {
  /** Its left side, from the side of the page. */
  x: number;
  /** The first baseline. */
  y: number;
  /** Where its last letters end. */
  bottom: number;
  /** The most lines it takes. */
  maxLines: number;
};

/** The small copy of the region that names it, from the side of its page. */
export const KEY: Box = { x: 0, y: 402, width: 14, height: 10 };
/** The room of the region's name beside its key. */
export const NAME_ROOM: NameRoom = { x: 22, y: 412, bottom: 430, maxLines: 2 };
/** The height a line runs along under its page, on the way to the key. */
export const TURN_Y = 390;
/**
 * The width of the only name, which may run on under both pages, and of the
 * two names where each page has its own.
 */
export const NAME_WIDTHS: Record<"only" | "own", number> = {
  only: 854,
  own: 388,
};
