import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";

/** The strength of the uncut slab, before the theme's tint strength. */
const QUIET_TINT = 0.12;

/**
 * The fill of work that has no piece of its own yet, for the whole slab and
 * for the ground of each piece. It is gray, so a tint always means a piece.
 */
export function useQuietFill(): { fill: string; fillOpacity: number } {
  const { color } = GraphicThemeHooks.useGraphicTokens();
  const { wash } = GraphicThemeHooks.useGraphicShapeScales();
  return { fill: color.textMuted, fillOpacity: wash(QUIET_TINT) };
}
