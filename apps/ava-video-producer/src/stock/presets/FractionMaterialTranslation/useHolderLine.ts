import { TextContrast } from "../../../videoTheme/TextContrast/TextContrast";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";

/** The least contrast at which a line on the ground can be made out. */
const VISIBLE = 1.5;

/**
 * The color of quiet lines that hold something, such as the desks
 * and the lines between parts. It is the theme's inactive color, unless that
 * one is too clear to be seen.
 */
export function useHolderLine(): string {
  const { color } = GraphicThemeHooks.useGraphicTokens();
  const contrast = TextContrast.getContrastRatioFromColors({
    foreground: color.inactive,
    background: color.ground,
  });
  return contrast >= VISIBLE ? color.inactive : color.textMuted;
}
