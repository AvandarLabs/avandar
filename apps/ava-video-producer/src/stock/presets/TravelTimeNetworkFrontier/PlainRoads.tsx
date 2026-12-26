import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../primitives/useCappedStroke/useCappedStroke";
import { useQuietLineColor } from "../../primitives/useQuietLineColor/useQuietLineColor";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getShapeFromRoadEnds } from "./getShapeFromRoadEnds";
import type { NetworkRoadsProps } from "./NetworkMap.types";
import type { ReactNode } from "react";

/** All roads as they are before anyone travels on them. */
export function PlainRoads({
  roads,
  accent,
}: Readonly<NetworkRoadsProps>): ReactNode {
  const profile = GraphicThemeHooks.useGraphicTokens().sketch.shape;
  const strokeWidth = useCappedStroke("default");
  const quiet = useQuietLineColor({ accent, on: "ground" });
  return roads.map(({ id, from, to }) => {
    return (
      <SteadyShape
        key={id}
        shape={getShapeFromRoadEnds([from, to])}
        profile={profile}
        stroke={quiet}
        strokeWidth={strokeWidth}
      />
    );
  });
}
