import { getSteadySketchProfile } from "../../../primitives/SteadyShape/getSteadySketchProfile/getSteadySketchProfile";
import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../../primitives/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { SketchShape } from "../../../../videoTheme/getSketchPathsFromShape/getSketchPathsFromShape";
import type { GridName, Point } from "../registrationPlaces.constants";
import type { ReactNode } from "react";

type Props = {
  grid: GridName;
  /** Its middle, which is the exact place. */
  point: Point;
  /** Half its width. */
  reach: number;
  fill: string;
  stroke: string;
};

/** The heaviest outline that leaves a number room inside a mark. */
const HEAVIEST = 1.5;
/** The share of the usual wobble that a mark this small has room for. */
const WOBBLE = 1 / 3;

function _getShape({
  grid,
  point: { x, y },
  reach,
}: Readonly<Pick<Props, "grid" | "point" | "reach">>): SketchShape {
  return grid === "source"
    ? { kind: "circle", cx: x, cy: y, r: reach }
    : {
        kind: "path",
        d: [
          `M${x} ${y - reach}`,
          `L${x + reach} ${y}`,
          `L${x} ${y + reach}`,
          `L${x - reach} ${y}`,
          "Z",
        ].join(" "),
      };
}

/**
 * The mark of a place: a circle in the numbers of the first grid, and a
 * diamond in those of the second. The list and the grids share both. Its
 * outline follows the theme as far as its number leaves room.
 */
export function LandmarkShape({
  fill,
  stroke,
  ...place
}: Readonly<Props>): ReactNode {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const strokeWidth = Math.min(useCappedStroke("default"), HEAVIEST);
  const shape = _getShape(place);
  const steady = getSteadySketchProfile({
    shape,
    profile: sketch.shape,
    paint: { stroke, strokeWidth, fill: "none" },
  });
  return (
    <SteadyShape
      {...{ shape, fill, stroke, strokeWidth }}
      profile={{ ...steady, roughness: steady.roughness * WOBBLE }}
    />
  );
}
