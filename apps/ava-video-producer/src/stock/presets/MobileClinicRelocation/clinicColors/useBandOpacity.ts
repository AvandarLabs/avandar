import { getColorOver } from "../../../primitives/getColorOver/getColorOver";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { DISTINCT, getContrastOver, READABLE } from "./getContrastOver";
import { useGroundColors } from "./useGroundColors";

/** From all of the theme's tint down to nothing, in equal steps. */
const SHARES = Array.from({ length: 21 }, (_, index) => {
  return 1 - index / 20;
});

/** Something on a lit row that has to stand out from it. */
type Mark = {
  color: string;
  /** The contrast it needs. */
  least: number;
  /** What it keeps of a contrast that is lower than that without a tint too. */
  kept: number;
};

/** Names keep all but what is lost to rounding, and shapes nearly all. */
const KEPT = { name: 0.99, shape: 0.9 };

/** Whether something stands out from a band as it has to on one ground. */
function _isClear({
  mark: { color, least, kept },
  ground,
  band,
}: Readonly<{ mark: Mark; ground: string; band: string }>): boolean {
  const bare = getContrastOver({ color, behind: ground });
  const needed = bare < least ? kept * bare : least;
  return getContrastOver({ color, behind: band }) >= needed;
}

/**
 * How strongly a lit row is tinted in the accent color: as the theme says, as
 * long as the names, the ring and the figure on it still stand out. A theme
 * may have any accent and any tint, on a ground that is painted in any color.
 */
export function useBandOpacity(accent: string): number {
  const { alpha, color, text } = GraphicThemeHooks.useGraphicTokens();
  const tint = GraphicThemeHooks.useGraphicShapeScales().wash(alpha.tint);
  const grounds = useGroundColors();
  const marks: Mark[] = [
    { color: text.graphic.data.color, least: READABLE, kept: KEPT.name },
    { color: color.text, least: DISTINCT, kept: KEPT.shape },
    { color: accent, least: DISTINCT, kept: KEPT.shape },
  ];
  const share = SHARES.find((candidate) => {
    return grounds.every((ground) => {
      const opacity = candidate * tint;
      const band = getColorOver({ color: accent, behind: ground, opacity });
      return marks.every((mark) => {
        return _isClear({ mark, ground, band });
      });
    });
  });
  return (share ?? 0) * tint;
}
