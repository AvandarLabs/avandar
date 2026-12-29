import { prop } from "@avandar/utils";
import { BUFFER_CUES } from "../bufferCues.constants";
import { getPointOnRoute } from "./copyScheduleHelpers";
import { useCopyPlan } from "./useCopyPlan";
import type { StagePoint } from "../bufferLayout.constants";
import type { BufferPlace } from "../getBufferPlaces";

/** A copy of a point inside, on its way or in the result. */
export type BufferCopy = {
  place: BufferPlace;
  /** Its place in the result, from 0. */
  rank: number;
  point: StagePoint;
  hasLeft: boolean;
  hasLanded: boolean;
};

/** Every copy on a frame, and whether the result can be counted. */
export function useBufferCopies({
  places,
  origin,
  frame,
}: Readonly<{
  places: readonly BufferPlace[];
  /** The middle of the circle on the stage. */
  origin: StagePoint;
  frame: number;
}>): { copies: BufferCopy[]; isCounted: boolean } {
  const inside = places.filter(({ isInside }) => {
    return isInside;
  });
  const marks = [origin, ...places.map(prop("point"))];
  const plan = useCopyPlan({ inside, marks });
  const { travel, starts, routes, getProgress } = plan;
  const copies = inside.map((place, rank) => {
    const elapsed = frame - starts[rank];
    const progress = getProgress({ frame: elapsed, travel });
    return {
      place,
      rank,
      point: getPointOnRoute({ route: routes[rank], progress }),
      hasLeft: elapsed >= 0,
      hasLanded: elapsed >= travel,
    };
  });
  const isCounted =
    copies.length === 0
      ? frame >= BUFFER_CUES.empty
      : copies.every(prop("hasLanded"));
  return { copies, isCounted };
}
