import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { GLYPH_RADIUS, WIDEST_LINE } from "./BarRace.constants";
import type { SketchShape } from "../../../videoTheme/getSketchPathsFromShape/getSketchPathsFromShape";
import type { ReactNode } from "react";

type Props = {
  /** The bar's position in the list, which picks the shape. */
  barIndex: number;
  /** What the mark stands at, for tests and other readers of the markup. */
  place: "origin" | "callout" | "legend";
  x: number;
  y: number;
  color: string;
};

/** How much farther a pointed mark reaches, to look as large as a round one. */
const POINT_REACH = 1.2;

/** One shape per place in the list: circle, square, triangle, diamond. */
const SHAPE_MAKERS = [
  ({ x, y, r }) => {
    return { kind: "circle", cx: x, cy: y, r };
  },
  ({ x, y, r }) => {
    const side = r * 1.8;
    return {
      kind: "rect",
      x: x - side / 2,
      y: y - side / 2,
      width: side,
      height: side,
    };
  },
  ({ x, y, r }) => {
    return {
      kind: "path",
      d: `M${x} ${y - r} L${x + r * POINT_REACH} ${y + r} L${x - r * POINT_REACH} ${y + r} Z`,
    };
  },
  ({ x, y, r }) => {
    const reach = r * POINT_REACH;
    return {
      kind: "path",
      d: `M${x} ${y - reach} L${x + reach} ${y} L${x} ${y + reach} L${x - reach} ${y} Z`,
    };
  },
] as const satisfies ReadonlyArray<
  (at: Readonly<{ x: number; y: number; r: number }>) => SketchShape
>;

/**
 * The mark that names one bar without its color. The same one stands in
 * front of the bar, at its callout and in the legend, so two bars with one
 * color or one name can still be told apart.
 */
export function BarGlyph({
  barIndex,
  place,
  x,
  y,
  color,
}: Readonly<Props>): ReactNode {
  const { sketch, stroke } = GraphicThemeHooks.useGraphicTokens();
  const outline = Math.min(stroke.hairline, WIDEST_LINE);
  const makeShape = SHAPE_MAKERS[barIndex % SHAPE_MAKERS.length];
  return (
    <g data-bar-glyph={place} data-bar={barIndex}>
      <SteadyShape
        shape={makeShape({ x, y, r: GLYPH_RADIUS - outline / 2 })}
        profile={sketch.shape}
        fill={color}
        stroke={color}
        strokeWidth={outline}
      />
    </g>
  );
}
