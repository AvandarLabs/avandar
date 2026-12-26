import { getCueProgress } from "../../../primitives/CueFadeIn/getCueProgress/getCueProgress";
import { getStepCue } from "../../../primitives/CueFadeIn/getStepCue/getStepCue";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { SUPPRESSION_CUES } from "../suppressionCues.constants";

/** From one gate to the next, before the theme spreads or gathers them. */
const GATE_STAGGER = 4;
/** The frames each gate keeps to move. */
const GATE_FRAMES = 14;
/** How far a gate is shut before the rule is applied. */
const UNDECIDED = 0.5;

/** How far the gate of a cell is shut on a frame, from 0 to 1. */
export function useGateShut({
  frame,
  index,
  numCells,
  isHeldBack,
}: Readonly<{
  frame: number;
  index: number;
  numCells: number;
  isHeldBack: boolean;
}>): number {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const cue = getStepCue({
    cue: SUPPRESSION_CUES.gates,
    end: SUPPRESSION_CUES.gatesSet,
    index,
    numSteps: numCells,
    needed: GATE_FRAMES,
    stagger: motion.scaleStagger(GATE_STAGGER),
  });
  const progress = getCueProgress({
    ...{ frame, cue },
    frames: motion.scale(GATE_FRAMES),
    last: cue + GATE_FRAMES,
    easing: motion.travel.easing,
  });
  return isHeldBack
    ? UNDECIDED + (1 - UNDECIDED) * progress
    : UNDECIDED * (1 - progress);
}
