import { MARKER_REACH } from "./coordinationPlan.constants";
import { getPlaceCenter } from "./getPlaceCenter";
import type { StagePoint } from "./coordinationPlan.types";

type Options = Readonly<{ place: StagePoint; teamIndex: number }>;

/**
 * Finds where a team's marker stands at a place. Every team has its own corner
 * of every place, so the corner a team moves to is always free.
 */
export function getMarkerSlot({ place, teamIndex }: Options): StagePoint {
  const center = getPlaceCenter(place);
  return {
    x: center.x + (teamIndex % 2 === 0 ? -MARKER_REACH.x : MARKER_REACH.x),
    y: center.y + (teamIndex < 2 ? -MARKER_REACH.y : MARKER_REACH.y),
  };
}
