import { getLandingEasingFromCurve } from "../../primitives/getLandingEasingFromCurve/getLandingEasingFromCurve";
import { getSteadyProgress } from "../../primitives/getSteadyProgress/getSteadyProgress";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getWayFromProgress } from "./getWayFromProgress";
import { PLANNER_CUES } from "./plannerCues";
import type { Visit } from "./getVisitFromInput";
import type { PlannerBox } from "./plannerPlaces";

/**
 * Where the visit is on a frame. The worker brings it along the lane over the
 * calendar and down. The person takes it back up, along the lane and down
 * again, or straight along its day if only the time changes.
 */
export function useVisitPlace({
  visit: { waiting, proposed, agreed },
  frame,
}: Readonly<{ visit: Visit; frame: number }>): PlannerBox {
  const { travel } = GraphicThemeHooks.useGraphicMotion();
  const easing = getLandingEasingFromCurve(travel.easing);
  const { brought, proposed: lands, moved, docked } = PLANNER_CUES;
  const isMoved = frame > moved;
  const lane = waiting.y;
  const isSameDay = proposed.x === agreed.x;
  const corners = isMoved
    ? [
        proposed,
        ...(isSameDay
          ? []
          : [
              { x: proposed.x, y: lane },
              { x: agreed.x, y: lane },
            ]),
        agreed,
      ]
    : [waiting, { x: proposed.x, y: lane }, proposed];
  const progress = getSteadyProgress({
    frame,
    from: isMoved ? moved : brought,
    to: isMoved ? docked : lands,
    easing,
  });
  const { x, y } = getWayFromProgress({ corners, progress }).slice(-1)[0];
  return { ...proposed, x, y };
}
