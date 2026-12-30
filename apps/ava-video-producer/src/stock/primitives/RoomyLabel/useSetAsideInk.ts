import { TextContrast } from "../../../videoTheme/TextContrast/TextContrast";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getColorOver } from "../getColorOver/getColorOver";
import { useCardInk } from "./useCardInk";

/** The contrast from which WCAG 2 calls text readable. */
const READABLE = 4.5;

/**
 * The color of a row that is out: the theme's muted color, as long as it can
 * be read and is quieter than the words of the other rows. Otherwise theirs.
 */
export function useSetAsideInk(): string {
  const { color, text } = GraphicThemeHooks.useGraphicTokens();
  const usual = useCardInk("surface") ?? text.graphic.data.color;
  const behind = getColorOver({ color: color.surface, behind: color.ground });
  const [quiet, loud] = [color.textMuted, usual].map((ink) => {
    return TextContrast.getContrastRatioFromColors({
      foreground: getColorOver({ color: ink, behind }),
      background: behind,
    });
  });
  return quiet >= READABLE && quiet < loud ? color.textMuted : usual;
}
