import { SceneLabel } from "./SceneLabel";
import type { ReactNode } from "react";

/**
 * Slope context and intervention captions remain outside the transport path.
 */
export function ContourLabels(): ReactNode {
  return (
    <g>
      <SceneLabel slotId="boundary.slopeLabel" />
      <SceneLabel slotId="boundary.periodLabel" />
      <SceneLabel slotId="decision.actorLabel" />
      <SceneLabel slotId="decision.actionLabel" />
      <SceneLabel slotId="intervention.label" />
      <SceneLabel slotId="copy.boundary" />
    </g>
  );
}
