import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";

/** The widest outline that leaves the brief and the address readable. */
const MAX_LINE_WIDTH = 3;

/**
 * The width of every outline of the envelope, its brief and the tray: the
 * theme's thinnest line, within what the envelope's flaps have room for.
 */
export function useEnvelopeLineWidth(): number {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  return Math.min(scales.stroke(tokens.stroke.hairline), MAX_LINE_WIDTH);
}
