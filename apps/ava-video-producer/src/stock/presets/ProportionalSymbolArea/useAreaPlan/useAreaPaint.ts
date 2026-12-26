import { TextContrast } from "../../../../videoTheme/TextContrast/TextContrast";
import { getColorOver } from "../../../primitives/getColorOver/getColorOver";
import { useCardInk } from "../../../primitives/RoomyLabel/useCardInk";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";

/** The colors and lines of tiles and discs, as they look on the map. */
export type AreaPaint = {
  accent: string;
  tile: string;
  /** A finished disc and each of its parts. */
  disc: string;
  /** The line between two parts, before they become one disc. */
  divider: string;
  /** A value in its disc. */
  value: string;
  /** A number or a value on the map, where the theme's own is lost there. */
  tag: string | undefined;
  outlineWidth: number;
  lineWidth: number;
};

/**
 * Opaque colors for everything that overlaps on the map. Tiles, parts and
 * discs cover each other while the units move, and none of them may show
 * through another.
 */
export function useAreaPaint(accent: string): AreaPaint {
  const { black, white } = GraphicThemeHooks.useGraphicTheme().mantine;
  const { atomic } = GraphicThemeHooks.useGraphicTheme();
  const { alpha, color, text } = GraphicThemeHooks.useGraphicTokens();
  const map = getColorOver({ color: color.surface, behind: color.ground });
  const strength = atomic.opacity["55"];
  const disc = getColorOver({ color: accent, opacity: strength, behind: map });
  const getContrast = (foreground: string): number => {
    return TextContrast.getContrastRatioFromColors({
      foreground: getColorOver({ color: foreground, behind: disc }),
      background: disc,
    });
  };
  const inks = [text.graphic.data.color, color.ground, black, white];
  return {
    accent,
    tile: getColorOver({
      color: accent,
      opacity: Math.min(alpha.dimmed, strength),
      behind: map,
    }),
    disc,
    divider: map,
    value: inks.reduce((best, ink) => {
      return getContrast(ink) > getContrast(best) ? ink : best;
    }),
    tag: useCardInk("surface"),
    outlineWidth: useCappedStroke("hairline"),
    lineWidth: useCappedStroke("emphasis"),
  };
}
