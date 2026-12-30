import type { StockTextLayout } from "../../contracts/stockTextLayout/stockTextLayout.types";

/** How far a text's letters reach past its first and last baselines. */
export type LetterReach = { above: number; below: number; numLines: number };

/**
 * What Arial's printable ASCII paints on either side of a baseline, as shares
 * of the type size. "$" is the tallest and "g" one of the deepest.
 */
const ARIAL_ASCII = { above: 0.785, below: 0.21 };
/** Room for accents, other scripts and the fonts that stand in for Arial. */
const ANY_LETTER = { above: 1, below: 0.3 };

/**
 * The letters of a measured text above its first baseline and below its last
 * one, for whatever stands over or under it or is drawn around it, such as a
 * speech bubble. A bundled font gives the ink of the very letters, but never
 * less than its capitals above the baseline. Other fonts come without glyph
 * shapes and get a share of the type size that their letters stay within.
 */
export function getLetterReachFromLayout(
  layout: Readonly<StockTextLayout>,
): LetterReach {
  const { slot } = layout;
  const { text, role, fontSize } = slot;
  // Classic text has no measured ink, only the known height of its letters.
  if (layout.profile === "classic") {
    const isPlainArial = role.fontId === "arial" && /^[\x20-\x7e]*$/.test(text);
    const { above, below } = isPlainArial ? ARIAL_ASCII : ANY_LETTER;
    return {
      above: above * fontSize,
      below: below * fontSize,
      numLines: layout.lines.length,
    };
  }
  const { lines } = layout.layout;
  const first = lines[0]?.run;
  const last = lines[lines.length - 1]?.run;
  const outline = (role.strokeWidth ?? 0) / 2;
  return {
    above:
      outline + Math.max(first?.capHeight ?? 0, -(first?.inkBounds?.yMin ?? 0)),
    below: outline + (last?.inkBounds?.yMax ?? 0),
    numLines: lines.length,
  };
}
