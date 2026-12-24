import { TextContrast } from "../../../videoTheme/TextContrast/TextContrast";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";

/**
 * The color of the words about a case off view. It is the theme's quiet text
 * color. In a theme where that stands out more than ordinary text, it is the
 * color of what is inactive. Read by `CaseRow` and `OffViewSign`.
 */
export function useQuietColor(): string {
  const { color, text } = GraphicThemeHooks.useGraphicTokens();
  const getContrast = (foreground: string): number => {
    return TextContrast.getContrastRatioFromColors({
      foreground,
      background: color.ground,
    });
  };
  return getContrast(color.textMuted) <
    getContrast(text.graphic.data.color ?? color.text)
    ? color.textMuted
    : color.inactive;
}
