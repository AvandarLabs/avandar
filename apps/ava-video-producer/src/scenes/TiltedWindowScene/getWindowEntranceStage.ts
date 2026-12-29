import { getSteadyProgress } from "../../stock/primitives/getSteadyProgress/getSteadyProgress";
import type { WindowStage } from "./WindowMotion/WindowMotion.types";

/**
 * The stage a window enters on: the theme's own, or a bounded one for a window
 * that would meet its neighbor, or wait out of sight, on a curve that backs off
 * or swings past. A bounded entrance only moves forward and never passes its
 * place. A curve that only rises stays as it is, a slow one included.
 */
export function getWindowEntranceStage({
  stage,
  durationInFrames,
  bounded = false,
}: Readonly<{
  stage: WindowStage;
  /** How long the entrance takes, which sets where the curve is read. */
  durationInFrames: number;
  bounded?: boolean;
}>): WindowStage {
  // A stopped tempo gives a length without an end, and no curve to read.
  if (!bounded || !Number.isFinite(durationInFrames)) {
    return stage;
  }
  const { motion } = stage;
  const { easing } = motion.entrance;
  return {
    ...stage,
    motion: {
      ...motion,
      entrance: {
        ...motion.entrance,
        easing: (progress) => {
          return getSteadyProgress({
            frame: progress * durationInFrames,
            from: 0,
            to: durationInFrames,
            easing,
          });
        },
      },
    },
  };
}
