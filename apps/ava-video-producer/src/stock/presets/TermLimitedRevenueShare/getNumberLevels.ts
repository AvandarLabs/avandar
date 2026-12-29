import { BAR, SCALE } from "./revenueLayout.constants";
import type { PeriodPlace } from "./revenueLayout.constants";

/** The height of a digit, with a little air over it. */
const DIGIT = 0.75;
/** From the numbers of a scale to the amounts below them. */
const ROW_GAP = 24;

/** The baselines of the numbers under a bar and of the amounts of its parts. */
export function getNumberLevels({
  place: { bar, amounts },
  fontSize,
}: Readonly<{ place: PeriodPlace; fontSize: number }>): {
  scale: number;
  amounts: number;
} {
  const height = DIGIT * fontSize;
  const scale = bar.y + BAR.height + SCALE.numbers + height;
  return {
    scale,
    amounts: amounts.isBeside
      ? bar.y + (BAR.height + height) / 2
      : scale + ROW_GAP + height,
  };
}
