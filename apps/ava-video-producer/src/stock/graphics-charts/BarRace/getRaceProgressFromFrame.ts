import { getSteadyProgress } from "../../primitives/getSteadyProgress/getSteadyProgress";
import { STOCK_LOOP_FRAMES } from "../../registry/legacyStockEntry";
import {
  GROW_AT,
  LAUNCH_SHARE,
  RACE_AT,
  RACE_FRAMES,
  READING_HOLD,
} from "./BarRace.constants";
import type { BarRaceMotion, RaceProgress } from "./BarRace.types";

/**
 * The two ramps every bar is posed from: how far it has grown, and how far
 * the race has come. Neither runs back or past its end, whatever curve the
 * theme names. A slow theme gives up some of a ramp's length, so that both
 * periods can still be read before what follows them.
 */
export function getRaceProgressFromFrame({
  frame,
  motion,
}: Readonly<{ frame: number; motion: BarRaceMotion }>): RaceProgress {
  const grown = getSteadyProgress({
    frame,
    from: GROW_AT,
    to: Math.min(GROW_AT + motion.word, RACE_AT - READING_HOLD),
    easing: motion.reveal.easing,
  });
  const fadeOutAt = STOCK_LOOP_FRAMES - motion.loopFade.graphic;
  return {
    enter: frame < GROW_AT ? 0 : LAUNCH_SHARE + (1 - LAUNCH_SHARE) * grown,
    t: getSteadyProgress({
      frame,
      from: RACE_AT,
      to: Math.min(
        RACE_AT + motion.scale(RACE_FRAMES),
        fadeOutAt - READING_HOLD,
      ),
      easing: motion.travel.easing,
    }),
  };
}
