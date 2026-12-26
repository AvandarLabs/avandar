import { getSteadyProgress } from "../../primitives/getSteadyProgress/getSteadyProgress";
import { BASELINE_X, CELL, getColumnX } from "./cohortLayoutHelpers";
import type { VideoMotion } from "../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import type { ColumnCues } from "./getCohortSchedule";
import type { VisitState } from "./visitStateHelpers";

type GetPersonXOptions = {
  frame: number;
  row: number;
  states: readonly VisitState[];
  schedule: readonly ColumnCues[];
  motion: VideoMotion;
};

/**
 * Where a person is on a frame. They go to recorded visits only, straight
 * past any other one, and wait at the last one they reached.
 */
export function getPersonX({
  frame,
  row,
  states,
  schedule,
  motion,
}: Readonly<GetPersonXOptions>): number {
  return states.reduce((x, state, visitIndex) => {
    if (state !== "recorded") {
      return x;
    }
    const { departure, arrival } = schedule[visitIndex].rows[row];
    const progress = getSteadyProgress({
      frame,
      from: departure,
      to: arrival,
      easing: motion.travel.easing,
    });
    const stop = getColumnX(visitIndex) + CELL.figureX;
    return progress === 1 ? stop : x + (stop - x) * progress;
  }, BASELINE_X);
}
