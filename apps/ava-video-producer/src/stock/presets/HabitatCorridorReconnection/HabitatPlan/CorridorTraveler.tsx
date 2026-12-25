import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getPointOnRoute } from "../getPointOnRoute";
import type { RoutePoint } from "../../../primitives/RoutePath/getRoutePointFromProgress";
import type { ReactNode } from "react";

type Props = {
  ground: string;
  points: readonly RoutePoint[];
  progress: number;
};

const RADIUS = 6;

/** Something on its way along the strip. It stands for no real animal. */
export function CorridorTraveler({
  ground,
  points,
  progress,
}: Readonly<Props>): ReactNode {
  const { color, sketch } = GraphicThemeHooks.useGraphicTokens();
  const { x, y } = getPointOnRoute({ points, progress });
  return (
    <SteadyShape
      data-illustrative-traversal
      shape={{ kind: "circle", cx: x, cy: y, r: RADIUS }}
      profile={sketch.shape}
      fill={color.highlight}
      stroke={ground}
      strokeWidth={useCappedStroke("default")}
    />
  );
}
