import { TextContrast } from "../../../../videoTheme/TextContrast/TextContrast";
import { getColorOver } from "../../../primitives/getColorOver/getColorOver";
import { useCardInk } from "../../../primitives/RoomyLabel/useCardInk";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";

/** The colors and lines of the map. */
export type ClusterPaint = {
  /** The mark of a point. */
  mark: string;
  /** Its number. */
  number: string;
  /** The ring at the place of a point that is away. */
  origin: string;
  /** Numbers and lines on the map itself. */
  ink: string;
  lineWidth: number;
  /** The short lines from a mark to its number, which others stand close to. */
  leaderWidth: number;
};

/** The heaviest line that has room between numbers. */
const MOST_LEADER_WIDTH = 2;

/**
 * Opaque colors for marks that pass over each other, and numbers that can be
 * read on them.
 */
export function useClusterPaint(accent: string): ClusterPaint {
  const { atomic, mantine } = GraphicThemeHooks.useGraphicTheme();
  const { alpha, color, text } = GraphicThemeHooks.useGraphicTokens();
  const lineWidth = useCappedStroke("hairline");
  const map = getColorOver({ color: color.surface, behind: color.ground });
  const mark = getColorOver({
    color: accent,
    opacity: atomic.opacity["55"],
    behind: map,
  });
  const getContrast = (foreground: string): number => {
    return TextContrast.getContrastRatioFromColors({
      foreground: getColorOver({ color: foreground, behind: mark }),
      background: mark,
    });
  };
  const usual = text.graphic.data.color;
  const inks = [usual, color.ground, mantine.black, mantine.white];
  return {
    mark,
    number: inks.reduce((best, ink) => {
      return getContrast(ink) > getContrast(best) ? ink : best;
    }),
    origin: getColorOver({
      color: accent,
      opacity: Math.min(alpha.dimmed, atomic.opacity["55"]),
      behind: map,
    }),
    ink: useCardInk("surface") ?? usual,
    lineWidth,
    leaderWidth: Math.min(lineWidth, MOST_LEADER_WIDTH),
  };
}
