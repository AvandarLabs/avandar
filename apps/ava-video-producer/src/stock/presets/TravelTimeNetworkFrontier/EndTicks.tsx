import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getShapeFromRoadEnds } from "./getShapeFromRoadEnds";
import { getTickFromTip } from "./getTickFromTip";
import type { NetworkRoadsProps } from "./NetworkMap.types";
import type { ReactNode } from "react";

/** A line across every place where the budget ends on a road. */
export function EndTicks({
  roads,
  accent,
}: Readonly<NetworkRoadsProps>): ReactNode {
  const profile = GraphicThemeHooks.useGraphicTokens().sketch.shape;
  const strokeWidth = useCappedStroke("default");
  return roads.flatMap((road) => {
    return road.tips.map((tip, index) => {
      return (
        <SteadyShape
          key={`${road.id}:${index}`}
          data-end-tick={road.id}
          shape={getShapeFromRoadEnds(getTickFromTip({ road, tip }))}
          profile={profile}
          stroke={accent}
          strokeWidth={strokeWidth}
        />
      );
    });
  });
}
