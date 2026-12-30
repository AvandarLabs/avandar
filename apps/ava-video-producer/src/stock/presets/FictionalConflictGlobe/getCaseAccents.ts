import { getSteadyProgress } from "../../primitives/getSteadyProgress/getSteadyProgress";
import type { VideoMotion } from "../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import type { ChipSide } from "./getChipSides";
import type { GlobePlace } from "./getGlobePlaces";

/** The frames all accents share, after the globe has come to a stop. */
const WINDOW = 11;
const LONGEST_FADE = 3;

type GetCaseAccentsOptions = {
  opening: readonly GlobePlace[];
  final: readonly GlobePlace[];
  finalSides: ReadonlyArray<ChipSide | undefined>;
  sweepEnd: number;
  frame: number;
  motion: Pick<VideoMotion, "chip" | "reveal" | "exit">;
};

/** How strong an accent is at one frame of its beat. */
function _getStrength({
  frame,
  before,
  length,
  motion,
}: Readonly<
  Pick<GetCaseAccentsOptions, "frame" | "motion"> & {
    /** The last frame before the beat. */
    before: number;
    /** How many frames it lasts. */
    length: number;
  }
>): number {
  // Between two frames nothing of it shows early either.
  if (frame < before + 1 || frame > before + length) {
    return 0;
  }
  // A short beat fades faster, so that it still reaches its full strength.
  const longestFade = Math.min(LONGEST_FADE, Math.ceil(length / 3));
  const rise = getSteadyProgress({
    frame,
    from: before,
    to: before + Math.min(motion.chip, longestFade),
    easing: motion.reveal.easing,
  });
  const end = before + length + 1;
  const fall = getSteadyProgress({
    frame,
    from: end - Math.min(motion.exit.duration, longestFade),
    to: end,
    easing: motion.exit.easing,
  });
  return rise * (1 - fall);
}

/**
 * How strongly each case is accented at one frame, in list order. Once the
 * globe is still, the first case that has come into view is marked together
 * with its row. So is every case without room for a chip, because nothing else
 * ties its mark to its row. They take turns down the list, one at a time, and
 * share the frames that a single accent has. Read by `useGlobeCases`.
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
  const accented = final.flatMap(({ isFront }, index) => {
    return index === arrival || (isFront && !finalSides[index]) ? [index] : [];
  });
  const length = Math.floor(WINDOW / accented.length);
  return final.map((_place, index) => {
    const turn = accented.indexOf(index);
    return turn < 0
      ? 0
      : _getStrength({
          frame,
          before: sweepEnd + turn * length,
          length,
          motion,
        });
  });
}
