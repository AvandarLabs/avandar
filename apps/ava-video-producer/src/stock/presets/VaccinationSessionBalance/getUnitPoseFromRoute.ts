import { Motion } from "../../../motion";
import { getForwardProgress } from "../../primitives/getForwardProgress/getForwardProgress";
import { SESSION_GEOMETRY } from "./sessionGeometry.constants";
import type { SessionUnitRoute } from "./getSessionLayoutFromInput/getSessionLayoutFromInput";

type UnitPose = {
  x: number;
  y: number;
  /** How far the unit has left its port, from 0 on the shelf to 1 overhead. */
  liftProgress: number;
  /**
   * How far a lost unit is inside the loss tray: 0 until its lower edge
   * meets the opening, 1 at rest. Always 0 for every other outcome.
   */
  lossContact: number;
};

function _getLossContact({
  route,
  y,
}: Readonly<{ route: SessionUnitRoute; y: number }>): number {
  if (route.outcome !== "discarded") {
    return 0;
  }
  const lowerEdge = y + SESSION_GEOMETRY.unit.height / 2;
  const restingEdge = route.terminalY + SESSION_GEOMETRY.unit.height / 2;
  const { openingY } = SESSION_GEOMETRY.lossTray;
  return Math.min(
    1,
    Math.max(0, (lowerEdge - openingY) / (restingEdge - openingY)),
  );
}

/**
 * The center of a unit on one frame of its route, with how far it has left
 * the carrier and entered the loss tray. It never turns back on its route,
 * whatever curve the theme moves it along.
 *
 * `DoseToken` places and colors its unit from it, and `SessionFurniture`
 * lights the loss tray from the same contact, so the two always agree.
 */
export function getUnitPoseFromRoute({
  route,
  frame,
  easing,
}: Readonly<{
  route: SessionUnitRoute;
  frame: number;
  easing: (progress: number) => number;
}>): UnitPose {
  const [liftProgress, travelProgress, descentProgress] = [
    { from: route.liftAt, to: route.liftedAt },
    { from: route.travelAt, to: route.arrivedAt },
    { from: route.descendAt, to: route.landAt },
  ].map((leg) => {
    return getForwardProgress({ ...leg, frame, easing });
  });
  const laneY = Motion.mix({
    t: liftProgress,
    from: SESSION_GEOMETRY.carrier.shelfY,
    to: route.laneY,
  });
  const y = Motion.mix({
    t: descentProgress,
    from: laneY,
    to: route.terminalY,
  });
  return {
    x: Motion.mix({
      t: travelProgress,
      from: route.portX,
      to: route.terminalX,
    }),
    y,
    liftProgress,
    lossContact: _getLossContact({ route, y }),
  };
}
