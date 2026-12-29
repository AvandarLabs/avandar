import type { VideoMotion } from "../../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";

/** One step: the last frame it still rests on and the frame it is done on. */
export type BatterySpan = { from: number; to: number };

/** The steps of one cycle. Each one waits for the step before it. */
export type BatterySchedule = {
  charge: BatterySpan;
  /** The operator's hand travels. It is on the button at `to`. */
  reach: BatterySpan;
  dispatch: BatterySpan;
};

/** The motion tokens the cycle reads. */
type BatteryMotion = Pick<VideoMotion, "scale" | "whip" | "loopFade">;

/** The last frame the battery holds only what it started with. */
const CHARGE_FROM = 35;
/** Frames of each step at the theme's own tempo. */
const STEP_FRAMES = { charge: 29, pause: 10, dispatch: 30 } as const;
/** The fewest frames that show a step, however fast the theme is. */
const LEAST_STEP_FRAMES = 2;
const LOOP_FRAMES = 180;
/** Reading time kept between the finished account and the loop fade. */
const HOLD_FRAMES = 12;

/**
 * Frames of every step under one theme's motion. A step starts from the
 * resolved end of the one before it, so no tempo can let energy out before
 * the charge is complete and the button is pressed. A tempo too slow for the
 * loop shortens all steps alike, which keeps their order and the reading
 * hold. One too fast to show a step still gives it its fewest frames. Read by
 * `getBatteryLedgerFromFrame`.
 */
export function getBatteryScheduleFromMotion(
  motion: BatteryMotion,
): BatterySchedule {
  const [charge, pause, reach, dispatch] = [
    motion.scale(STEP_FRAMES.charge),
    motion.scale(STEP_FRAMES.pause),
    motion.whip,
    motion.scale(STEP_FRAMES.dispatch),
  ].map((frames) => {
    return Math.max(LEAST_STEP_FRAMES, frames);
  });
  // The account is written on the frame after the dispatch is done.
  const latestEnd = LOOP_FRAMES - motion.loopFade.graphic - HOLD_FRAMES - 1;
  const fit = Math.min(
    1,
    (latestEnd - CHARGE_FROM) / (charge + pause + reach + dispatch),
  );
  const charged = CHARGE_FROM + charge * fit;
  const reachFrom = charged + pause * fit;
  const pressed = reachFrom + reach * fit;
  return {
    charge: { from: CHARGE_FROM, to: charged },
    reach: { from: reachFrom, to: pressed },
    dispatch: { from: pressed, to: pressed + dispatch * fit },
  };
}
