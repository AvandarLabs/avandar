import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";

/** The widest outline that leaves a letter room in the lowest piece. */
const MOST_STROKE = 2;

/** The width of the outline of the slab, and of each piece cut from it. */
export function useSettledStroke(): number {
  const { stroke } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  return Math.min(scales.stroke(stroke.hairline), MOST_STROKE);
}
