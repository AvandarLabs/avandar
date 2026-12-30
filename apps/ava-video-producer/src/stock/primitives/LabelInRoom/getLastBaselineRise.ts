import { getLetterReachFromLayout } from "./getLetterReachFromLayout";
import type { StockTextLayout } from "../../contracts/stockTextLayout/stockTextLayout.types";

/** The distance of lines a theme that names none gets. */
const DEFAULT_LINE_HEIGHT = 1.3;

/**
 * How far a measured label's last baseline is under its first one, for what
 * stands under the label or for a label that grows upward.
 */
export function getLastBaselineRise(fitted: Readonly<StockTextLayout>): number {
  const { fontSize, role } = fitted.slot;
  const { numLines } = getLetterReachFromLayout(fitted);
  return (
    Math.max(0, numLines - 1) *
    fontSize *
    (role.lineHeight ?? DEFAULT_LINE_HEIGHT)
  );
}
