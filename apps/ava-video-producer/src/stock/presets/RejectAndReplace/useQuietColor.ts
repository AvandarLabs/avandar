import { TextContrast } from "../../../videoTheme/TextContrast/TextContrast";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";

/**
 * The color of the words that stand behind an option's name. A theme's muted
 * color may stand out more than its text color does. Then these words take the
 * text color, so what was set aside never outshines what was selected.
 */
export function useQuietColor(): string {
  const { surface, text, textMuted } =
    GraphicThemeHooks.useGraphicTokens().color;
  const [quiet, usual] = [textMuted, text].map((foreground) => {
    return TextContrast.getContrastRatioFromColors({
      foreground,
      background: surface,
    });
  });
  return quiet < usual ? textMuted : text;
}
