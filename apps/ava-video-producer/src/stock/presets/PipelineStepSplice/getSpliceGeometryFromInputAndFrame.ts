import { prop } from "@avandar/utils";
import { Motion } from "../../../motion";
import { getForwardProgress } from "../../primitives/getForwardProgress/getForwardProgress";
import { getLandingEasingFromCurve } from "../../primitives/getLandingEasingFromCurve/getLandingEasingFromCurve";
import { getSpliceScheduleFromMotion } from "./getSpliceScheduleFromMotion";
import { SpliceModuleShared } from "./SpliceModule/SpliceModuleShared/SpliceModuleShared";
import type { VideoMotion } from "../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import type { Input } from "./PipelineStepSplice.schema";

/** One step's card, at its place on the current frame. */
export type SpliceStep = {
  id: string;
  label: string;
  isInserted: boolean;
  x: number;
  y: number;
};

/** The width of a joint between two cards that stand next to each other. */
export const JOINT_WIDTH = 30;
/** From one card's left edge to the next one's. */
const PITCH = SpliceModuleShared.STEP_BOX.width + JOINT_WIDTH;
const CANVAS_WIDTH = 960;
/** The top of the inserted card before it comes down. */
export const RAISED_Y = 154;
/** The top of every card of the chain. */
export const CHAIN_Y = 290;

/** The left edge of one card in a centered chain. */
function _getChainX({
  index,
  numSteps,
}: Readonly<{ index: number; numSteps: number }>): number {
  const { width } = SpliceModuleShared.STEP_BOX;
  const chainWidth = (numSteps - 1) * PITCH + width;
  return (CANVAS_WIDTH - chainWidth) / 2 + index * PITCH;
}

/**
 * Every card's place on one frame, in the final order: the original cards
 * make room, then the inserted one comes down between them. Read by
 * `PipelineStepSplice`, which hangs the joints and the caption on it.
 */
export function getSpliceGeometryFromInputAndFrame({
  input,
  frame,
  motion,
}: Readonly<{
  input: Input;
  frame: number;
  motion: VideoMotion;
}>): SpliceStep[] {
  const { steps } = input;
  const { opening, landing } = getSpliceScheduleFromMotion({
    motion,
    numOriginals: steps.length - 1,
  });
  // The card meets its joints on the last frame of its way, on every curve.
  const easing = getLandingEasingFromCurve(motion.travel.easing);
  const separation = getForwardProgress({ frame, ...opening, easing });
  const descent = getForwardProgress({ frame, ...landing, easing });
  const insertedIndex = steps.findIndex(prop("isInserted"));
  return steps.map((step, index) => {
    const finalX = _getChainX({ index, numSteps: steps.length });
    if (step.isInserted) {
      const y = Motion.mix({ t: descent, from: RAISED_Y, to: CHAIN_Y });
      return { ...step, x: finalX, y };
    }
    const originalX = _getChainX({
      index: index < insertedIndex ? index : index - 1,
      numSteps: steps.length - 1,
    });
    return {
      ...step,
      x: Motion.mix({ t: separation, from: originalX, to: finalX }),
      y: CHAIN_Y,
    };
  });
}
