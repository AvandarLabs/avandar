import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";

/** The color of each zone, on the map and in its table. */
export function useZoneColors(accent: string): string[] {
  const { accentAlt, highlight } = GraphicThemeHooks.useGraphicTokens().color;
  return [accent, accentAlt, highlight];
}
