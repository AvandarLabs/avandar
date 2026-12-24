import { LEAST_LINE_HEIGHT } from "../../../primitives/LabelInRoom/getLeastBottomFromLayout";
import type { ResolvedTypeStyle } from "../../../../videoTheme/videoTheme.types";

/**
 * A type style whose lines never run into each other. A theme may name a line
 * height that is less than its letters are high, which would paint the tails
 * of one line over the capitals of the next.
 */
export function getTypeStyleWithOpenLines(
  role: Readonly<ResolvedTypeStyle>,
): ResolvedTypeStyle {
  const { lineHeight = LEAST_LINE_HEIGHT } = role;
  return { ...role, lineHeight: Math.max(lineHeight, LEAST_LINE_HEIGHT) };
}
