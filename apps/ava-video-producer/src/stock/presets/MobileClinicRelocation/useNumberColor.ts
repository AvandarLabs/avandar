import { prop } from "@avandar/utils";
import { toRgba } from "@mantine/core";
import { TextContrast } from "../../../videoTheme/TextContrast/TextContrast";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";

/** The contrast from which WCAG 2 calls text readable. */
const READABLE = 4.5;

/** What one color looks like on another that it may let through. */
function _getPainted({
  color,
  behind,
}: Readonly<{ color: string; behind: string }>): string {
  const [ink, ground] = [toRgba(color), toRgba(behind)];
  const channels = (["r", "g", "b"] as const).map((channel) => {
    const mixed = ink.a * ink[channel] + (1 - ink.a) * ground[channel];
    return Math.round(mixed).toString(16).padStart(2, "0");
  });
  return `#${channels.join("")}`;
}

/**
 * The color of a number on a tag in the accent color: the theme's own color
 * for text on its accent, or else whichever of its other text colors is read
 * best there. A video may pick any accent, also one the theme's text color
 * is lost on.
 */
export function useNumberColor(accent: string): string {
  const { ground, onAccent, text } = GraphicThemeHooks.useGraphicTokens().color;
  const tag = _getPainted({ color: accent, behind: ground });
  const candidates = [onAccent, ground, text].map((color) => {
    const contrast = TextContrast.getContrastRatioFromColors({
      foreground: _getPainted({ color, behind: tag }),
      background: tag,
    });
    return { color, contrast };
  });
  const best = Math.max(...candidates.map(prop("contrast")));
  const enough = Math.min(READABLE, best);
  return candidates.find(({ contrast }) => {
    return contrast >= enough;
  })!.color;
}
