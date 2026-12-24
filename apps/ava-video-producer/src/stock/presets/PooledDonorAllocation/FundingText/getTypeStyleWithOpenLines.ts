import { LEAST_LINE_HEIGHT } from "../../../primitives/LabelInRoom/getLeastBottomFromLayout";
import type { ResolvedTypeStyle } from "../../../../videoTheme/videoTheme.types";

/**
 * A type style whose lines are never closer than letters need. A theme may
 * name any line height. In a font with measured letters, one tighter than the
 * letters are high is refused, even for a text on one line.
 */
export function getTypeStyleWithOpenLines(
  role: Readonly<ResolvedTypeStyle>,
): ResolvedTypeStyle {
  const { lineHeight = LEAST_LINE_HEIGHT } = role;
  return { ...role, lineHeight: Math.max(lineHeight, LEAST_LINE_HEIGHT) };
}
