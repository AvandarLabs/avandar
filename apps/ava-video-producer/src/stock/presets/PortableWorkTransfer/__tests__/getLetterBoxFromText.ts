import type { DrawnText } from "../../../../../tests/helpers/getDrawnStockPaintFromMarkup/getDrawnStockPaintFromMarkup";
import type { Box } from "./transferStage";

/**
 * How far Arial's printable ASCII reaches from its baseline, as shares of the
 * type size: up to the top of "$" and down to the foot of "g".
 */
const ARIAL = { above: 0.782, below: 0.21 };

/**
 * The box a text's own letters paint in. The shared paint reader gives a text
 * in a bundled font exactly that, but gives Arial a whole type size above the
 * baseline and 0.3 below, which no ASCII letter fills. Use it where labels
 * may stand as close as their letters allow.
 */
export function getLetterBoxFromText(text: Readonly<DrawnText>): Box {
  const { left, right, top, bottom, lines, fontSize, label } = text;
  const [first, last] = [lines[0], lines[lines.length - 1]].map((line) => {
    return line.baselineY ?? Number.NaN;
  });
  const isArial = Math.abs(first - fontSize - top) < 1e-6;
  return isArial && /^[\x20-\x7e]*$/.test(label)
    ? {
        left,
        right,
        top: first - ARIAL.above * fontSize,
        bottom: last + ARIAL.below * fontSize,
      }
    : { left, right, top, bottom };
}
