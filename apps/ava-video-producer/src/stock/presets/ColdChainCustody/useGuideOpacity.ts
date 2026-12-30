import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";

/** The faintest a rail or the bracket can be and still be seen on a row. */
const FAINTEST = 0.4;

/**
 * How strong the rails and the bracket are drawn: as the theme's guides, but
 * never so faint that they are lost. The rails show the way of the containers,
 * and the bracket that the tallies are counted at the last stop.
 */
export function useGuideOpacity(): number {
  return Math.max(GraphicThemeHooks.useGraphicTokens().alpha.guide, FAINTEST);
}
