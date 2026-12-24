import { getSteadyProgress } from "../../primitives/getSteadyProgress/getSteadyProgress";
import type { VideoMotion } from "../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import type { ChipSide } from "./getChipSides";
import type { GlobePlace } from "./getGlobePlaces";

const LONGEST = 11;
/** All accents together are over well before the graphic fades. */
const ROOM_FRAMES = 28;
const LONGEST_FADE = 3;

type GetCaseAccentsOptions = {
  opening: readonly GlobePlace[];
  final: readonly GlobePlace[];
  finalSides: ReadonlyArray<ChipSide | undefined>;
  sweepEnd: number;
  frame: number;
  motion: Pick<VideoMotion, "chip" | "reveal" | "exit">;
};

/**
 * How strongly each case is accented at one frame, in list order. Once the
 * globe is still, the first case that has come into view is marked together
 * with its row. Cases without room for a chip follow one by one, because
 * nothing else ties their mark to their row. Read by `FictionalConflictGlobe`.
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
  const order = final.flatMap(({ isFront }, index) => {
    return isFront && !finalSides[index] && index !== arrival ? [index] : [];
  });
  const accented = arrival < 0 ? order : [arrival, ...order];
  const length = Math.min(LONGEST, Math.floor(ROOM_FRAMES / accented.length));
  return final.map((_place, index) => {
    const rank = accented.indexOf(index);
    const before = sweepEnd + rank * length;
    if (rank < 0 || frame <= before || frame > before + length) {
      return 0;
    }
    const rise = getSteadyProgress({
      frame,
      from: before,
      to: before + Math.min(motion.chip, LONGEST_FADE),
      easing: motion.reveal.easing,
    });
    const fall = getSteadyProgress({
      frame,
      from: before + length + 1 - Math.min(motion.exit.duration, LONGEST_FADE),
      to: before + length + 1,
      easing: motion.exit.easing,
    });
    return rise * (1 - fall);
  });
}
