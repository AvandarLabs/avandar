import { getCueProgress } from "../../../primitives/CueFadeIn/getCueProgress/getCueProgress";
import { getStepCue } from "../../../primitives/CueFadeIn/getStepCue/getStepCue";
import { AREA_CUES } from "../areaCues.constants";
import type { VideoMotion } from "../../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";

/** From one unit to the next before the theme spreads or gathers them. */
const UNIT_STAGGER = 6;
/** Units stay countable even where a theme starts everything at once. */
const LEAST_STAGGER = 2;
/** The longest and the shortest a unit takes, in frames. */
const LONGEST = 5;
const SHORTEST = 1;

/**
 * How far one unit has come into its circle, from 0 to 1. The units of every
 * site come in on the same frames, one after the other.
 */
export function getUnitProgress({
  frame,
  unit,
  numUnits,
  motion,
}: Readonly<{
  frame: number;
  unit: number;
  /** The units of the largest site. */
  numUnits: number;
  motion: VideoMotion;
}>): number {
  const { firstUnit: cue, unitsIn: end } = AREA_CUES;
  const frames = Math.min(LONGEST, Math.max(SHORTEST, motion.press.duration));
  const stagger = motion.scaleStagger(UNIT_STAGGER) || 0;
  const unitCue =
    numUnits === 1
      ? cue
      : getStepCue({
          ...{ cue, end, index: unit, numSteps: numUnits, needed: LONGEST },
          stagger: Math.max(LEAST_STAGGER, stagger),
        });
  return getCueProgress({
    frame,
    cue: unitCue,
    frames,
    last: end,
    easing: motion.reveal.easing,
  });
}
