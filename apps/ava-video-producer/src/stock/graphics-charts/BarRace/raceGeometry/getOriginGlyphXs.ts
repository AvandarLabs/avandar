import { GLYPH_RADIUS, ORIGIN_GLYPH_X, ROW, SEAM } from "../BarRace.constants";
import type { RaceBar } from "../BarRace.types";
import type { BarBox } from "./raceGeometry.types";

/** The distance between the centers of two marks side by side. */
const COLUMN_WIDTH = 2 * (GLYPH_RADIUS + SEAM);

/**
 * A place for each bar among the bars it trades ranks with. Two bars that
 * pass each other never get the same one. Bars that keep their order never
 * come close, so they may share.
 */
function _getColumns(bars: readonly RaceBar[]): number[] {
  return bars.reduce<number[]>((columns, bar, index) => {
    const taken = columns.filter((_, other) => {
      return (
        Math.sign(bars[other].from - bar.from) !==
        Math.sign(bars[other].to - bar.to)
      );
    });
    const free = bars.findIndex((_, column) => {
      return !taken.includes(column);
    });
    return [...columns.slice(0, index), free];
  }, []);
}

/**
 * Where the mark in front of each bar stands. Marks line up while the rows
 * are apart and step aside from each other before two bars meet, so all of
 * them stay whole through a crossing.
 */
export function getOriginGlyphXs({
  bars,
  boxes,
}: Readonly<{
  bars: readonly RaceBar[];
  boxes: readonly BarBox[];
}>): number[] {
  const gaps = boxes.flatMap(({ top }, index) => {
    return boxes.slice(index + 1).map((other) => {
      return Math.abs(other.top - top);
    });
  });
  const closest = Math.min(ROW.pitch, ...gaps);
  const spread = Math.min(
    1,
    (ROW.pitch - closest) / (ROW.pitch - COLUMN_WIDTH),
  );
  return _getColumns(bars).map((column) => {
    return ORIGIN_GLYPH_X - column * COLUMN_WIDTH * spread;
  });
}
