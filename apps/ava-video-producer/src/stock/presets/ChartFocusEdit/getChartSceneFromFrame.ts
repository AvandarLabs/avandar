import { getSteadyProgress } from "../../primitives/getSteadyProgress/getSteadyProgress";
import {
  getChartScheduleFromMotion,
  type ChartStep,
} from "./getChartScheduleFromMotion";
import type { VideoMotion } from "../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import type { Input } from "./ChartFocusEdit.schema";

/** How far each step of the chart has come on one frame, from 0 to 1. */
export type ChartScene = {
  /** How far each row has appeared, from the top. */
  rows: number[];
  /** How far names and numbers are on their way to the bars. */
  move: number;
  /** How far the bars without focus have softened. */
  soften: number;
  /** How far the minor grid lines have stepped back. */
  recede: number;
  /** How far the guide along the names' old lane has appeared. */
  guide: number;
  /** Whether the second heading has taken the place of the first. */
  isRefined: boolean;
  /** How far the second heading and the pointer have appeared. */
  arrival: number;
};

/** Progress of a step that is untouched before its cue, even by a fraction. */
function _getStepProgress({
  frame,
  step,
  easing,
}: Readonly<{
  frame: number;
  step: ChartStep;
  easing: (progress: number) => number;
}>): number {
  return frame < step.cue
    ? 0
    : getSteadyProgress({ frame, from: step.cue - 1, to: step.end, easing });
}

/**
 * What `ChartFocusEdit` shows on one frame. Names and numbers only move when
 * the treatment labels bars directly, and bars only soften when it has a
 * focus. The quiet marks step back or in with the treatment's first change.
 */
export function getChartSceneFromFrame({
  frame,
  input,
  motion,
}: Readonly<{
  frame: number;
  input: Input;
  motion: VideoMotion;
}>): ChartScene {
  const schedule = getChartScheduleFromMotion({
    motion,
    numRows: input.categories.length,
  });
  const isMoving = input.treatment !== "focus";
  const [travel, reveal] = [motion.travel.easing, motion.reveal.easing];
  const move = _getStepProgress({ frame, step: schedule.move, easing: travel });
  const focus = _getStepProgress({
    frame,
    step: schedule.focus,
    easing: travel,
  });
  const arrival = _getStepProgress({
    frame,
    step: schedule.arrival,
    easing: reveal,
  });
  return {
    rows: schedule.rows.map((step) => {
      return _getStepProgress({ frame, step, easing: reveal });
    }),
    move: isMoving ? move : 0,
    soften: input.treatment === "direct-labels" ? 0 : focus,
    recede: isMoving ? move : focus,
    guide: isMoving
      ? _getStepProgress({ frame, step: schedule.guide, easing: reveal })
      : arrival,
    isRefined: frame >= schedule.focus.cue,
    arrival,
  };
}
