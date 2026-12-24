import { Motion } from "../../../motion";
import { getSteadyProgress } from "../../primitives/getSteadyProgress/getSteadyProgress";
import type { VideoMotion } from "../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import type { Input } from "./FictionalConflictGlobe.schema";

/** The one turn of the globe and the view at every frame of it. */
export type GlobeSweep = {
  /** The last still frame of the opening view. */
  start: number;
  /** The first frame of the final view. */
  end: number;
  getLongitude: (frame: number) => number;
};

const SWEEP = { start: 30, frames: 78, latestEnd: 120 };

/**
 * Turns the globe once, the shorter way round, from the first authored
 * longitude to the second. Read by `FictionalConflictGlobe` for the view and
 * by the chips and accents that depend on where a case comes to stand.
 */
export function getGlobeSweep({
  longitudeSweep: { start, end },
  motion,
}: Readonly<{
  longitudeSweep: Input["longitudeSweep"];
  motion: Pick<VideoMotion, "scale" | "travel">;
}>): GlobeSweep {
  const turn = ((end - start + 540) % 360) - 180;
  const landing = Math.min(
    SWEEP.start + motion.scale(SWEEP.frames),
    SWEEP.latestEnd,
  );
  return {
    start: SWEEP.start,
    end: Math.ceil(landing),
    getLongitude: (frame) => {
      return Motion.mix({
        t: getSteadyProgress({
          frame,
          from: SWEEP.start,
          to: Math.ceil(landing),
          easing: motion.travel.easing,
        }),
        from: start,
        to: start + turn,
      });
    },
  };
}
