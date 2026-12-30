import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";

/** The heaviest grid line that still stands back behind the states. */
const HEAVIEST_LINE = 3;

/** The width of the table's outline and of every line in it. */
export function useGridStrokeWidth(): number {
  const { stroke } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  return Math.min(HEAVIEST_LINE, scales.stroke(stroke.hairline));
}
