import { prop } from "@avandar/utils";
import { toRgba } from "@mantine/core";
import { getColorOver } from "../../../primitives/getColorOver/getColorOver";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getContrastOver, READABLE } from "./getContrastOver";
import { useGroundColors } from "./useGroundColors";

/**
 * The colors of a numbered tag in the accent color. A video may pick any
 * accent, also one the theme's text color is lost on.
 *
 * The tag is opaque, because tags stand on more than one ground. An accent
 * that lets something through looks as it does over the picture's ground. The
 * number has the theme's own color for text on its accent if that can be read
 * there, or else the first other color of the theme that can.
 */
export function useTagColors(accent: string): { tag: string; number: string } {
  const { mantine } = GraphicThemeHooks.useGraphicTheme();
  const { ground, onAccent, text } = GraphicThemeHooks.useGraphicTokens().color;
  const [painted] = useGroundColors();
  const behind = getColorOver({ color: accent, behind: painted });
  const colors = [onAccent, ground, text, mantine.black, mantine.white];
  const candidates = colors.map((color) => {
    return { color, contrast: getContrastOver({ color, behind }) };
  });
  const best = Math.max(...candidates.map(prop("contrast")));
  const enough = Math.min(READABLE, best);
  return {
    tag: toRgba(accent).a < 1 ? behind : accent,
    number: candidates.find(({ contrast }) => {
      return contrast >= enough;
    })!.color,
  };
}
