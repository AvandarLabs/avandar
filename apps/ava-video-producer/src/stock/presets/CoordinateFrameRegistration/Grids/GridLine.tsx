import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import {
  GRID,
  type Axis,
  type GridName,
} from "../registrationPlaces.constants";
import type { ReactNode } from "react";

type Props = {
  /** The square it crosses from edge to edge. */
  grid: GridName;
  /** The axis it marks a value of: an upright line marks an x. */
  axis: Axis;
  /** That value, in the numbers of the square. */
  at: number;
  color: string;
};

/** One thin line across the square of a grid. */
export function GridLine({
  grid,
  axis,
  at,
  color,
}: Readonly<Props>): ReactNode {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const strokeWidth = useCappedStroke("hairline");
  const { top, size, unit } = GRID;
  const left = GRID.left[grid];
  const [x, y] = [left + at * unit, top + at * unit];
  return (
    <SteadyShape
      shape={
        axis === "x"
          ? { kind: "line", x1: x, y1: top, x2: x, y2: top + size }
          : { kind: "line", x1: left, y1: y, x2: left + size, y2: y }
      }
      profile={sketch.shape}
      stroke={color}
      strokeWidth={strokeWidth}
    />
  );
}
