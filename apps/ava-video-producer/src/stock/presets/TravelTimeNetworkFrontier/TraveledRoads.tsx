import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getShapeFromRoadEnds } from "./getShapeFromRoadEnds";
import type { NetworkRoadsProps } from "./NetworkMap.types";
import type { ReactNode } from "react";

/** The stretches the clock has come along, up to exactly where it is. */
export function TraveledRoads({
  roads,
  accent,
}: Readonly<NetworkRoadsProps>): ReactNode {
  const profile = GraphicThemeHooks.useGraphicTokens().sketch.shape;
  const strokeWidth = useCappedStroke("emphasis");
  return roads.flatMap(({ id, from, to, stretches }) => {
    return stretches.map((stretch) => {
      const ends = stretch.map((share) => {
        return {
          x: from.x + share * (to.x - from.x),
          y: from.y + share * (to.y - from.y),
        };
      });
      return (
        <g key={`${id}:${stretch[0] > 0}`} data-frontier-road={id}>
          <SteadyShape
            shape={getShapeFromRoadEnds(ends)}
            profile={profile}
            stroke={accent}
            strokeWidth={strokeWidth}
          />
        </g>
      );
    });
  });
}
