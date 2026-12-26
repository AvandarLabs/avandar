import { getTextAtColumnLineHeight } from "./transferTextBoxHelpers";
import type { TextInBox } from "./transferTextBoxHelpers";

/** How far a text's letters reach past its first and last baselines. */
type LetterReach = { above: number; below: number; lineCount: number };

/**
 * What Arial's printable ASCII paints on either side of a baseline, as shares
 * of the type size. "$" is the tallest and "g" one of the deepest.
 */
const ARIAL_ASCII = { above: 0.785, below: 0.21 };
/** Room for accents, other scripts and the fonts that stand in for Arial. */
const ANY_LETTER = { above: 1, below: 0.3 };

/**
 * Measures a text's letters in its column. A bundled font gives the ink of
 * the very letters, but never less than its capitals above the baseline, so a
 * short lowercase ID keeps as much room as any other. Other fonts come without
 * glyph shapes and get a share of the type size that their letters stay
 * within. Undefined for a text that does not fit its column at all.
 */
export function getLetterReach(
  options: Readonly<TextInBox>,
): LetterReach | undefined {
  const { text, role, box } = options;
  const measured = getTextAtColumnLineHeight(options);
  if (!measured.ok) {
    return undefined;
  }
  /* oxlint-disable-next-line video-theme/no-preset-profile-branches --
     Classic text has no measured ink, only the known height of its letters. */
  if (measured.value.profile === "classic") {
    const isPlainArial = role.fontId === "arial" && /^[\x20-\x7e]*$/.test(text);
    const { above, below } = isPlainArial ? ARIAL_ASCII : ANY_LETTER;
    return {
      above: above * box.fontSize,
      below: below * box.fontSize,
      lineCount: measured.value.lines.length,
    };
  }
  const { lines } = measured.value.layout;
  const first = lines[0]?.run;
  const last = lines[lines.length - 1]?.run;
  const outline = (role.strokeWidth ?? 0) / 2;
  return {
    above:
      outline + Math.max(first?.capHeight ?? 0, -(first?.inkBounds?.yMin ?? 0)),
    below: outline + (last?.inkBounds?.yMax ?? 0),
    lineCount: lines.length,
  };
}

/** Where a text's first letters begin, for whatever stands above them. */
export function getLetterTop(options: Readonly<TextInBox>): number {
  const { box } = options;
  return box.y - (getLetterReach(options)?.above ?? box.fontSize);
}
