import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";

/** The widest stroke that leaves a gap to the next row of placeholders. */
const MAX_WIDTH = 10;

/** The width of the strokes that stand in for words: the theme's emphasis. */
export function usePlaceholderWidth(): number {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  return Math.min(scales.stroke(tokens.stroke.emphasis), MAX_WIDTH);
}
