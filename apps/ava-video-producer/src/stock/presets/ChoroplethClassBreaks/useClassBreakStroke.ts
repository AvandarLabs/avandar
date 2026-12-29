import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";

/** The heaviest line that keeps clear of the words beside it. */
const HEAVIEST = 3;

/** A line weight of the theme, as heavy as zones and cards have room for. */
export function useClassBreakStroke(weight: "hairline" | "emphasis"): number {
  const { stroke } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  return Math.min(scales.stroke(stroke[weight]), HEAVIEST);
}
