import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";

/** The two colors that districts take in turn, in the order of the list. */
export function useDistrictColors(accent: string): string[] {
  const { accentAlt } = GraphicThemeHooks.useGraphicTokens().color;
  return [accent, accentAlt, accent, accentAlt];
}
