import { SteadyRect } from "../../../primitives/SteadyShape/SteadyRect";
import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { STORMWATER_PLACES } from "../stormwaterPlaces.constants";
import { makePathFromPoints } from "./makePathFromPoints";
import type { Point } from "./getLinePart";
import type { ReactNode } from "react";

type Props = {
  slotLeft: number;
  points: readonly Point[];
  color: string;
};

/** The outline of the way and of the place it leads to. */
export function OutletWay({
  slotLeft,
  points,
  color,
}: Readonly<Props>): ReactNode {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const strokeWidth = useCappedStroke("hairline");
  return (
    <>
      <SteadyShape
        shape={{ kind: "path", d: makePathFromPoints(points) }}
        profile={sketch.shape}
        stroke={color}
        strokeWidth={strokeWidth}
      />
      <SteadyRect
        {...STORMWATER_PLACES.slot}
        x={slotLeft}
        fill="none"
        stroke={color}
        strokeWidth={strokeWidth}
      />
    </>
  );
}
