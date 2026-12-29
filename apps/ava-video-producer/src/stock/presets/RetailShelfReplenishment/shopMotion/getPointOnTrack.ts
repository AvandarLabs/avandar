import { getPointOnPath, type Point } from "./getPointOnPath";
import { getTravelProgress } from "./shelfScheduleHelpers";
import type { VideoMotion } from "../../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import { propLte } from "@avandar/utils";

/** One move of a hand or a body: from one frame to another along a path. */
export type TrackLeg = {
  from: number;
  to: number;
  points: readonly Point[];
};

/**
 * Where something is that makes one move after another and waits in between.
 * Each move has to set out where the one before it ended. Before the first
 * one it is at `start`.
 */
export function getPointOnTrack({
  start,
  legs,
  frame,
  motion,
}: Readonly<{
  start: Point;
  /** In the order of their frames. */
  legs: readonly TrackLeg[];
  frame: number;
  motion: VideoMotion;
}>): Point {
  const leg = legs
    .filter(propLte("from", frame))
    .at(-1);
  return leg
    ? getPointOnPath({
        points: leg.points,
        progress: getTravelProgress({
          frame,
          from: leg.from,
          to: leg.to,
          motion,
        }),
      })
    : start;
}
