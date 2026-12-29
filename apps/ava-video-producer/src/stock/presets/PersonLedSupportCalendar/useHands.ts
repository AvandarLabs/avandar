import { getWayFromProgress } from "./getWayFromProgress";
import { PLANNER_CUES } from "./plannerCues";
import {
  PLANNER,
  TAB,
  type PlannerBox,
  type PlannerPoint,
} from "./plannerPlaces";
import { useReach } from "./useReach";
import type { Visit } from "./getVisitFromInput";

/** Where each hand rests, at the end of the lane on its own side. */
const REST = { participant: 150, worker: 884 } as const;
/** From the middle of the tab to a hand, so that two hold it side by side. */
const GRIP = 7;

const CUES = PLANNER_CUES;

/**
 * The way of an arm along the lane and down to the visit's tab, as far as the
 * hand has got. Its last point is the hand. It goes to where the visit is
 * going to rest, and waits above the visit if that is not there yet.
 */
function _getWayToTab({
  person,
  goal,
  place,
  reach,
}: Readonly<{
  person: keyof typeof REST;
  /** Where the visit is when the hand gets to it. */
  goal: PlannerBox;
  /** Where the visit is now. */
  place: PlannerBox;
  reach: number;
}>): PlannerPoint[] {
  const side = person === "participant" ? -GRIP : GRIP;
  const x = goal.x + goal.width / 2 + side;
  return getWayFromProgress({
    corners: [
      { x: REST[person], y: PLANNER.armY },
      { x, y: PLANNER.armY },
      { x, y: goal.y - TAB.rise },
    ],
    progress: reach,
  }).map((point) => {
    return { ...point, y: Math.min(point.y, place.y - TAB.rise) };
  });
}

/**
 * Both hands' ways on a frame. The worker holds the visit until the person has
 * it, and touches it once more to agree. Only one of them ever moves it.
 */
export function useHands({
  visit,
  place,
  frame,
}: Readonly<{ visit: Visit; place: PlannerBox; frame: number }>): Record<
  keyof typeof REST,
  PlannerPoint[]
> {
  const participant = useReach({
    frame,
    out: [CUES.brought, CUES.handed],
    back: [CUES.docked, CUES.agreed - 4],
  });
  const agreeing = useReach({
    frame,
    out: [CUES.docked, CUES.agreed],
    back: [CUES.settled, CUES.rested],
  });
  const letGo = useReach({
    frame,
    // The worker has had the visit in hand from the start.
    out: [-1, 0],
    back: [CUES.handed, CUES.moved],
  });
  const worker = frame < CUES.docked ? letGo : agreeing;
  return {
    participant: _getWayToTab({
      person: "participant",
      goal: frame < CUES.proposed ? visit.proposed : place,
      place,
      reach: participant,
    }),
    worker: _getWayToTab({
      person: "worker",
      goal: place,
      place,
      reach: worker,
    }),
  };
}
