import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { Outcome } from "../getOutcomeFromRow";

/**
 * The color of everything that says where a row ends: its lit values, its key
 * and its point. One color for the map and one for every reason not to be
 * there.
 */
export function useOutcomeColor(accent: string): (outcome: Outcome) => string {
  const { highlight } = GraphicThemeHooks.useGraphicTokens().color;
  return (outcome) => {
    return outcome === "plotted" ? accent : highlight;
  };
}
