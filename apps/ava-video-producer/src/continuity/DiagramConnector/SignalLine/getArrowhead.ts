import {
  getLineLength,
  getLineUntil,
} from "./lineLengthHelpers/lineLengthHelpers";
import type { LinePoint } from "./lineLengthHelpers/lineLengthHelpers";

/**
 * The corners of an arrowhead that ends a line, its point on the line's tip. It
 * turns with the line, so it follows a bend.
 */
export function getArrowhead({
  line,
  length,
  reach,
}: Readonly<{
  line: readonly LinePoint[];
  /** From its point to its base, along the line. */
  length: number;
  /** From the line to its corners, on each side. */
  reach: number;
}>): LinePoint[] {
  const tip = line[line.length - 1];
  const back = getLineUntil({
    line,
    length: Math.max(0, getLineLength(line) - length),
  });
  const base = back[back.length - 1];
  const size = Math.hypot(tip.x - base.x, tip.y - base.y) || 1;
  const across = {
    x: (-(tip.y - base.y) / size) * reach,
    y: ((tip.x - base.x) / size) * reach,
  };
  return [
    tip,
    { x: base.x + across.x, y: base.y + across.y },
    { x: base.x - across.x, y: base.y - across.y },
  ];
}
