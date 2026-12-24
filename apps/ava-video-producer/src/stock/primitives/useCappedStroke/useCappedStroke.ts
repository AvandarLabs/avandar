import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";

/** The heaviest line that still leaves its neighbors and its own text free. */
const HEAVIEST = 5;

/** A line weight of the theme, as heavy as a dense graphic has room for. */
export function useCappedStroke(
  weight: "hairline" | "emphasis" | "default",
): number {
  const { stroke } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  return Math.min(scales.stroke(stroke[weight]), HEAVIEST);
}
