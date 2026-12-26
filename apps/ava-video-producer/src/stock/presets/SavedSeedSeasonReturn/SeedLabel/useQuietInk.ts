import { TextContrast } from "../../../../videoTheme/TextContrast/TextContrast";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";

/** The contrast from which WCAG 2 calls text readable. */
const READABLE = 4.5;

/**
 * The color of words on the ground that step back behind others. It is the
 * theme's muted text color, unless that one cannot be read or stands out more
 * than ordinary text, which then stays as it is.
 */
export function useQuietInk(): string | undefined {
  const { color, text } = GraphicThemeHooks.useGraphicTokens();
  const [quiet, usual] = [color.textMuted, text.graphic.data.color].map(
    (foreground) => {
      return TextContrast.getContrastRatioFromColors({
        foreground: foreground ?? color.text,
        background: color.ground,
      });
    },
  );
  return quiet >= READABLE && quiet < usual ? color.textMuted : undefined;
}
