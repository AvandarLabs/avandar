import type { DrawnText } from "../../../../../tests/helpers/getDrawnStockPaintFromMarkup/getDrawnStockPaintFromMarkup";
import type { Box } from "./getPaintedInkFromMarkup";

/**
 * The box a drawn text's letters stay within. The paint reader gives text in
 * Arial a whole type size above its baseline, whatever it says. Printable
 * ASCII needs less than that, and figures stand on their baseline, so this is
 * the box to judge distances by.
 */
export function getLetterBoxFromDrawnText(text: Readonly<DrawnText>): Box {
  const { lines, fontSize, label, top } = text;
  const [first, last] = [lines[0], lines[lines.length - 1]].map(
    ({ baselineY }) => {
      return baselineY ?? Number.NaN;
    },
  );
  const isArial = Math.abs(first - fontSize - top) < 1e-6;
  return isArial && /^[\x20-\x7e]*$/.test(label)
    ? {
        ...text,
        top: first - 0.785 * fontSize,
        bottom: last + (/^\d+$/.test(label) ? 0.02 : 0.21) * fontSize,
      }
    : text;
}
