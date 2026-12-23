import { getForwardProgress } from "../DecisionRoute/getForwardProgress";
import { MarkerDot } from "./MarkerDot";
import type { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { DecisionRoutePoint } from "../DecisionRoute/DecisionRoute";
import type { ReactNode } from "react";

type Props = {
  frame: number;
  accent: string;
  branchId: string;
  motion: ReturnType<typeof GraphicThemeHooks.useGraphicMotion>;
  point: DecisionRoutePoint;
  markerY: number;
};

const APPEAR_FROM = 12;
const APPEAR_TO = 18;

/** Renders the decision marker marker branch in authored paint order. */
export function DecisionMarkerMarkerBranch(
  options: Readonly<Props>,
): ReactNode {
  return (
    <g
      data-marker-branch={options.branchId}
      opacity={getForwardProgress({
        frame: options.frame,
        from: APPEAR_FROM,
        to: APPEAR_TO,
        easing: options.motion.reveal.easing,
      })}
    >
      <MarkerDot
        x={options.point.x}
        y={options.markerY}
        accent={options.accent}
      />
    </g>
  );
}
