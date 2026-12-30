import {
  MARKER_APPEAR_FROM,
  MARKER_DROP_FROM,
  getCueFadeProgress,
} from "../DecisionFork.constants";
import { MarkerDot } from "./MarkerDot";
import type { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { DecisionRoutePoint } from "../decisionRouteHelpers/decisionRouteHelpers";
import type { ReactNode } from "react";

type Props = {
  frame: number;
  accent: string;
  branchId: string;
  motion: ReturnType<typeof GraphicThemeHooks.useGraphicMotion>;
  point: DecisionRoutePoint;
  markerY: number;
};

/** Renders the decision marker marker branch in authored paint order. */
export function DecisionMarkerMarkerBranch(
  options: Readonly<Props>,
): ReactNode {
  return (
    <g
      data-marker-branch={options.branchId}
      opacity={getCueFadeProgress({
        frame: options.frame,
        from: MARKER_APPEAR_FROM,
        duration: options.motion.chip,
        finishBy: MARKER_DROP_FROM,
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
