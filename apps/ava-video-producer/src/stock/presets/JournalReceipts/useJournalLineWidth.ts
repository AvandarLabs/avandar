import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";

/** The widest outline that keeps tickets apart in the gutter and lanes. */
const MAX_LINE_WIDTH = 3;

/**
 * The width of every outline of the journal, its receipts and the pocket: the
 * theme's thinnest line, as wide as the lanes between them allow.
 */
export function useJournalLineWidth(): number {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  return Math.min(scales.stroke(tokens.stroke.hairline), MAX_LINE_WIDTH);
}
