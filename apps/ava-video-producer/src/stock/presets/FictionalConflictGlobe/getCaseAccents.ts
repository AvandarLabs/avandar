import { getSteadyProgress } from "../../primitives/getSteadyProgress/getSteadyProgress";
import type { VideoMotion } from "../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import type { ChipSide } from "./getChipSides";
import type { GlobePlace } from "./getGlobePlaces";

/** The frames of the one accent, after the globe has come to a stop. */
const LENGTH = 11;
const LONGEST_FADE = 3;

type GetCaseAccentsOptions = {
  opening: readonly GlobePlace[];
  final: readonly GlobePlace[];
  finalSides: ReadonlyArray<ChipSide | undefined>;
  sweepEnd: number;
  frame: number;
  motion: Pick<VideoMotion, "chip" | "reveal" | "exit">;
};

/** How strong the accent is at one frame. */
function _getStrength({
  frame,
  sweepEnd,
  motion,
}: Readonly<
  Pick<GetCaseAccentsOptions, "frame" | "sweepEnd" | "motion">
>): number {
  const end = sweepEnd + LENGTH;
  // Between two frames nothing of it shows early either.
  if (frame < sweepEnd + 1 || frame > end) {
    return 0;
  }
  const rise = getSteadyProgress({
    frame,
    from: sweepEnd,
    to: sweepEnd + Math.min(motion.chip, LONGEST_FADE),
    easing: motion.reveal.easing,
  });
  const fall = getSteadyProgress({
    frame,
    from: end + 1 - Math.min(motion.exit.duration, LONGEST_FADE),
    to: end + 1,
    easing: motion.exit.easing,
  });
  return rise * (1 - fall);
}

/**
 * How strongly each case is accented at one frame, in list order. Once the
 * globe is still, the first case that has come into view is marked together
 * with its row. So are the cases without room for a chip, at the same time,
 * because nothing else ties their mark to their row. Read by `useGlobeCases`.
 */
export function getCaseAccents({
  opening,
  final,
  finalSides,
  sweepEnd,
  frame,
  motion,
}: Readonly<GetCaseAccentsOptions>): number[] {
  const arrival = final.findIndex(({ isFront }, index) => {
    return isFront && !opening[index].isFront;
  });
  const strength = _getStrength({ frame, sweepEnd, motion });
  return final.map(({ isFront }, index) => {
    const isAccented = index === arrival || (isFront && !finalSides[index]);
    return isAccented ? strength : 0;
  });
}
