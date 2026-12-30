import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { INSTALLATION_CATEGORIES } from "./installationColors";

/**
 * The color of every installation a site plan can hold, in the order of the
 * installations. All of them are read however many there are, so the theme
 * editor lists the whole palette of the graphic.
 */
export function useInstallationColors(): readonly string[] {
  const { categorical } = GraphicThemeHooks.useGraphicTokens().color;
  return INSTALLATION_CATEGORIES.map((slot) => {
    return categorical[slot];
  });
}
