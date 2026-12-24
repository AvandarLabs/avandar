import { getSteadyProgress } from "../../primitives/getSteadyProgress/getSteadyProgress";
import {
  getChartScheduleFromMotion,
  type ChartStep,
} from "./getChartScheduleFromMotion";
import type { VideoMotion } from "../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import type { Input } from "./ChartFocusEdit.schema";

/**
 * What the chart shows on one frame. Texts are either there or not, because
 * one that fades in cannot be read on its cue. Shares go from 0 to 1.
 */
export type ChartScene = {
  /** Whether the bars, names and numbers are there. */
  isOpen: boolean;
  /** How far names and numbers are on their way to the bars. */
  move: number;
  /** How far the bars without focus have softened. */
  soften: number;
  /** How far the minor grid lines have stepped back. */
  recede: number;
  /** Whether the guide along the names' old lane is there. */
  hasGuide: boolean;
  /** Whether the second heading and the pointer are there. */
  isRefined: boolean;
};

/** Progress of a step that is untouched before its cue, even by a fraction. */
function _getStepProgress({
  frame,
  step,
  motion,
}: Readonly<{ frame: number; step: ChartStep; motion: VideoMotion }>): number {
  return frame < step.cue
    ? 0
    : getSteadyProgress({
        frame,
        from: step.cue - 1,
        to: step.end,
        easing: motion.travel.easing,
      });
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
  const schedule = getChartScheduleFromMotion(motion);
  const isMoving = input.treatment !== "focus";
  const move = _getStepProgress({ frame, step: schedule.move, motion });
  const focus = _getStepProgress({ frame, step: schedule.focus, motion });
  const firstChange = isMoving ? schedule.move : schedule.focus;
  return {
    isOpen: frame >= schedule.openingCue,
    move: isMoving ? move : 0,
    soften: input.treatment === "direct-labels" ? 0 : focus,
    recede: isMoving ? move : focus,
    hasGuide: input.showBeforeGuide && frame >= firstChange.cue,
    isRefined: frame >= schedule.focus.cue,
  };
}
