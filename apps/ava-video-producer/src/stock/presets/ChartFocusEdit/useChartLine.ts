import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";

/** The widest line that still leaves labels next to it free. */
const WIDEST = 4;

/** How wide the rules and guides of `ChartFocusEdit` are drawn. */
export function useChartLine(): number {
  const { stroke } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  return Math.min(scales.stroke(stroke.hairline), WIDEST);
}
