import { getColorOver } from "../../../primitives/getColorOver/getColorOver";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ROSTER_EDGES } from "../ClinicRoster/rosterPlaces.constants";
import type { ResolvedFill } from "../../../../videoTheme/videoTheme.types";

const PICTURE = { width: 960, height: 600 };
/** How many colors of a gradient are looked at, from one end to the other. */
const NUM_COLORS = 9;

/** The corners of the roster, as shares of the picture from its middle. */
const CORNERS = [ROSTER_EDGES.left, ROSTER_EDGES.right].flatMap((x) => {
  return [ROSTER_EDGES.top, ROSTER_EDGES.bottom].map((y) => {
    return { x: x / PICTURE.width - 0.5, y: y / PICTURE.height - 0.5 };
  });
});

/**
 * How far along a gradient the roster starts and ends, from 0 to 1. The ground
 * of a stock graphic turns its gradient around the middle of the picture, and
 * counts both sides of the picture as 1.
 */
function _getSpan(deg: number): { from: number; to: number } {
  const angle = ((deg - 90) * Math.PI) / 180;
  const shares = CORNERS.map(({ x, y }) => {
    const along = 0.5 + x * Math.cos(angle) + y * Math.sin(angle);
    return Math.min(1, Math.max(0, along));
  });
  return { from: Math.min(...shares), to: Math.max(...shares) };
}

/** The colors of a fill under the roster, on something opaque behind it. */
function _getColors({
  fill,
  behind,
}: Readonly<{ fill: ResolvedFill; behind: string }>): string[] {
  if (fill.type === "solid") {
    return [getColorOver({ color: fill.color, behind })];
  }
  const [first, last] = [fill.from, fill.to].map((color) => {
    return getColorOver({ color, behind });
  });
  const { from, to } = _getSpan(fill.deg);
  return Array.from({ length: NUM_COLORS }, (_, index) => {
    const opacity = from + ((to - from) * index) / (NUM_COLORS - 1);
    return getColorOver({ color: last, behind: first, opacity });
  });
}

/**
 * The opaque colors that the ground may have under the roster. A theme paints
 * the ground in a fill of its own, which need not be its `ground` color, or
 * even one color. A fill that lets something through may stand on anything
 * between black and white.
 */
export function useGroundColors(): string[] {
  const { black, white } = GraphicThemeHooks.useGraphicTheme().mantine;
  const { groundFill: fill } = GraphicThemeHooks.useGraphicTokens().color;
  const colors = [black, white].flatMap((behind) => {
    return _getColors({ fill, behind });
  });
  return [...new Set(colors)];
}
