import { toRgba } from "@mantine/core";
import { TextContrast } from "../../../../videoTheme/TextContrast/TextContrast";
import { useCardInk } from "../../../primitives/RoomyLabel/useCardInk";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";

/** The contrast from which WCAG 2 calls text readable. */
const READABLE = 4.5;

/** A color over an opaque one that may show through it. */
function _getColorOver({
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
 * The color of what is said about a row that stays at the source: the theme's
 * muted color, as long as it can be read and is quieter than the words of the
 * rows. Otherwise theirs.
 */
export function useStoppedInk(): string {
  const { color, text } = GraphicThemeHooks.useGraphicTokens();
  const usual = useCardInk("surface") ?? text.graphic.data.color;
  const behind = _getColorOver({ color: color.surface, behind: color.ground });
  const [quiet, loud] = [color.textMuted, usual].map((ink) => {
    return TextContrast.getContrastRatioFromColors({
      foreground: _getColorOver({ color: ink, behind }),
      background: behind,
    });
  });
  return quiet >= READABLE && quiet < loud ? color.textMuted : usual;
}
