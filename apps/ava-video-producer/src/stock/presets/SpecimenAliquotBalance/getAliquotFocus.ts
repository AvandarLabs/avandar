import { getSteadyProgress } from "../../primitives/getSteadyProgress/getSteadyProgress";
import type { VideoMotion } from "../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import type { AliquotSchedule } from "./aliquotScheduleHelpers";
import { propLte } from "@avandar/utils";

/** The child that is filling or being read, and how strongly it is marked. */
export type AliquotFocus = {
  /** The index of the active child. */
  child: number;
  childOpacity: number;
  /** The parent takes part in every transfer, so its mark stays on. */
  parentOpacity: number;
};

const LONGEST_FADE = 10;

/**
 * The pair `AliquotTubes` outlines at one frame. The mark is already visible
 * on the first frame of a child's window, moves to the next child without a
 * gap and leaves once the balance is written. Undefined while nothing moves.
 */
export function getAliquotFocus({
  schedule: { transfers, balanceAt },
  frame,
  motion,
}: Readonly<{
  schedule: AliquotSchedule;
  frame: number;
  motion: Pick<VideoMotion, "chip" | "exit">;
}>): AliquotFocus | undefined {
  const child =
    transfers.filter(propLte("start", frame)).length - 1;
  if (child < 0) {
    return undefined;
  }
  const getOpacitySince = (cue: number) => {
    return getSteadyProgress({
      frame,
      from: cue - 1,
      to: cue - 1 + Math.min(motion.chip, LONGEST_FADE),
      easing: motion.exit.easing,
    });
  };
  const left = getSteadyProgress({
    frame,
    from: balanceAt,
    to: balanceAt + Math.min(motion.exit.duration, LONGEST_FADE),
    easing: motion.exit.easing,
  });
  return left >= 1
    ? undefined
    : {
        child,
        childOpacity: getOpacitySince(transfers[child].start) * (1 - left),
        parentOpacity: getOpacitySince(transfers[0].start) * (1 - left),
      };
}
