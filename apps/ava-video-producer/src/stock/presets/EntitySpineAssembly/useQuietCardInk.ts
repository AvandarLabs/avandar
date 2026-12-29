import { toRgba } from "@mantine/core";
import { TextContrast } from "../../../videoTheme/TextContrast/TextContrast";
import { useCardInk } from "../../primitives/RoomyLabel/useCardInk";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";

/** The contrast from which WCAG 2 calls text readable. */
const READABLE = 4.5;

/**
 * The color of words that step back a little on a surface: the theme's muted
 * one, unless it is hard to read there or louder than the usual color.
 */
export function useQuietCardInk(): string | undefined {
  const { color, text } = GraphicThemeHooks.useGraphicTokens();
  const ink = useCardInk("surface");
  const isOpaque = [color.surface, color.textMuted].every((candidate) => {
    return toRgba(candidate).a === 1;
  });
  const getContrast = (foreground: string): number => {
    return TextContrast.getContrastRatioFromColors({
      foreground,
      background: color.surface,
    });
  };
  if (!isOpaque) {
    return ink;
  }
  const contrast = getContrast(color.textMuted);
  const isQuiet =
    contrast >= READABLE &&
    contrast <= getContrast(ink ?? text.graphic.data.color);
  return isQuiet ? color.textMuted : ink;
}
