import { getLetterReach } from "./letterReachHelpers";
import { COLUMN_LINE_HEIGHT } from "./transferTextBoxHelpers";
import type { ResolvedTypeStyle } from "../../../videoTheme/videoTheme.types";
import type { TextInBox } from "./transferTextBoxHelpers";

type Options = TextInBox & {
  /** Where the next thing under the text begins. */
  bottom: number;
};

/** Bare canvas left between a text's letters and what stands under them. */
const CLEARANCE = 1;

/**
 * The theme's type style, unchanged as long as the text ends above what stands
 * under it. A theme may set any line height, so a text on several lines can
 * need more room than there is. Its lines then move together, only as far as
 * it takes to fit, and never closer than its column is made for.
 */
export function getTypeStyleWithRoom(
  options: Readonly<Options>,
): ResolvedTypeStyle {
  const { role, box, bottom } = options;
  const { lineHeight = COLUMN_LINE_HEIGHT } = role;
  if (lineHeight <= COLUMN_LINE_HEIGHT) {
    return role;
  }
  const reach = getLetterReach(options);
  if (!reach || reach.lineCount < 2) {
    return role;
  }
  const room = bottom - CLEARANCE - reach.below - box.y;
  const widest = room / ((reach.lineCount - 1) * box.fontSize);
  const most = Math.max(widest, COLUMN_LINE_HEIGHT);
  return lineHeight <= most ? role : { ...role, lineHeight: most };
}
