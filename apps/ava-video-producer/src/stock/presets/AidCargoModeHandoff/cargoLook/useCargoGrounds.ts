import { getOpaqueColor } from "../../../primitives/getOpaqueColor/getOpaqueColor";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";

/** How many colors of a gradient are looked at, from one end to the other. */
const NUM_COLORS = 9;

/**
 * Every color of the ground behind `AidCargoModeHandoff` as the theme paints
 * it, without an alpha. That need not be the theme's `ground` color, or even
 * one color.
 */
export function useCargoGrounds(): string[] {
  const { groundFill: fill } = GraphicThemeHooks.useGraphicTokens().color;
  const ends = fill.type === "solid" ? [fill.color] : [fill.from, fill.to];
  const [first, last = first] = ends.map((color) => {
    return getOpaqueColor({ color, behind: color });
  });
  const colors = Array.from({ length: NUM_COLORS }, (_, index) => {
    const opacity = index / (NUM_COLORS - 1);
    return getOpaqueColor({ color: last, behind: first, opacity });
  });
  return [...new Set(colors)];
}
