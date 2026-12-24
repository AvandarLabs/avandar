import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getOpaqueColor } from "./getOpaqueColor";
import { useCargoFaces } from "./useCargoFaces";

/** How many colors of a gradient are looked at, from one end to the other. */
const NUM_COLORS = 9;

/**
 * Every color that a line of `AidCargoModeHandoff` may stand on, without an
 * alpha: the bodies it runs over, and the ground as the theme paints it. That
 * need not be the theme's `ground` color, or even one color.
 */
export function useCargoGrounds(): string[] {
  const { groundFill: fill } = GraphicThemeHooks.useGraphicTokens().color;
  const { surface } = useCargoFaces();
  const ends = fill.type === "solid" ? [fill.color] : [fill.from, fill.to];
  const [first, last = first] = ends.map((color) => {
    return getOpaqueColor({ color, behind: color });
  });
  const painted = Array.from({ length: NUM_COLORS }, (_, index) => {
    const opacity = index / (NUM_COLORS - 1);
    return getOpaqueColor({ color: last, behind: first, opacity });
  });
  return [...new Set([...painted, surface])];
}
