import type { DrawnText } from "../../../../../tests/helpers/getDrawnStockPaintFromMarkup/getDrawnStockPaintFromMarkup";
import type { Box } from "./getPaintedInkFromMarkup";

/** The characters of printable ASCII that hang under the baseline in Arial. */
const TAILS = /[$(),;@Q[\]_gjpqy{|}]/;

/** How far a last line of printable ASCII hangs under its baseline. */
function _getDepth({ label, lines }: Readonly<DrawnText>): number {
  if (/^\d+$/.test(label)) {
    return 0.02;
  }
  // The edge of a round letter dips under it as well.
  return TAILS.test(lines[lines.length - 1].text ?? label) ? 0.21 : 0.03;
}

/**
 * How far left of its place a text in Arial is painted. A browser also spaces
 * the last letter of a line from the nothing behind it, which the paint
 * reader leaves out, and centers the line with that space on its end.
 */
function _getTrailingShift({ attributes }: Readonly<DrawnText>): number {
  const spacing = Number(attributes["letter-spacing"] ?? 0);
  const shares: Record<string, number> = { middle: 0.5, end: 1 };
  return spacing * (shares[attributes["text-anchor"]] ?? 0);
}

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
  if (!isArial) {
    return text;
  }
  const shift = _getTrailingShift(text);
  const box = { ...text, left: text.left - shift, right: text.right - shift };
  return /^[\x20-\x7e]*$/.test(label)
    ? {
        ...box,
        top: first - 0.785 * fontSize,
        bottom: last + _getDepth(text) * fontSize,
      }
    : box;
}
