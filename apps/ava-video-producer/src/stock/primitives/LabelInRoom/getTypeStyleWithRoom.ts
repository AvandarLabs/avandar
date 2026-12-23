import { getTextFitInsideOwnBounds } from "../../textFit/getTextFitInsideOwnBounds";
import { getLastLineDepthFromLayout } from "./getLastLineDepthFromLayout";
import { getLetterReachFromLayout } from "./getLetterReachFromLayout";
import type { ResolvedTypeStyle } from "../../../videoTheme/videoTheme.types";
import type { WrappedTextSlot } from "../../contracts/stockTextLayout/stockTextLayout.types";

/**
 * The line height every layout must keep room for, on as many lines as a label
 * allows. It is also what a theme that names none gets from the text painters.
 */
const LEAST_LINE_HEIGHT = 1.3;
/** Keeps a label that fits exactly from being tightened by rounding. */
const ROUNDING = 1e-6;

/**
 * The theme's type style, unchanged as long as the label ends above `bottom`.
 * Otherwise with the widest line height that still fits, and never one closer
 * than 1.3. Read by `useLabelInRoom`.
 */
export function getTypeStyleWithRoom({
  slot,
  bottom,
}: Readonly<{ slot: WrappedTextSlot; bottom: number }>): ResolvedTypeStyle {
  const { role, y, fontSize } = slot;
  const { lineHeight = LEAST_LINE_HEIGHT } = role;
  if (lineHeight <= LEAST_LINE_HEIGHT) {
    return role;
  }
  // How a text breaks into lines does not depend on their distance, so the
  // lines can be counted before that is known.
  const measured = getTextFitInsideOwnBounds({
    ...slot,
    role: { ...role, lineHeight: LEAST_LINE_HEIGHT },
  });
  if (!measured.ok) {
    return role;
  }
  const { numLines } = getLetterReachFromLayout(measured.value);
  if (numLines < 2) {
    return role;
  }
  const depth = getLastLineDepthFromLayout(measured.value);
  const widest = (bottom - depth - y) / ((numLines - 1) * fontSize);
  const most = Math.max(widest, LEAST_LINE_HEIGHT);
  return lineHeight <= most + ROUNDING ? role : { ...role, lineHeight: most };
}
