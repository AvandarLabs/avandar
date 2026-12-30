import { TextContrast } from "../../../../videoTheme/TextContrast/TextContrast";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";

/**
 * The color of an end that nothing leads to: the theme's muted color, or its
 * line color where the muted one would outshine the line of the filter.
 */
export function useOpenEndColor(accent: string): string {
  const { ground, line, textMuted } =
    GraphicThemeHooks.useGraphicTokens().color;
  const [quiet, loud] = [textMuted, accent].map((foreground) => {
    return TextContrast.getContrastRatioFromColors({
      foreground,
      background: ground,
    });
  });
  return quiet < loud ? textMuted : line;
}
