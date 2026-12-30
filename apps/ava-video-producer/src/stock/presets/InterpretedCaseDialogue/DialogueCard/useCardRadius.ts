import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";

/** A rounder corner would cut into the speaker's name and the mark. */
const ROUNDEST = 36;

/** How round the corners of every card are. */
export function useCardRadius(): number {
  const { corner } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  return Math.min(scales.corner(corner.card), ROUNDEST);
}
