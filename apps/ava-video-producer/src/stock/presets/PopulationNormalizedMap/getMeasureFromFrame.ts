import { getForwardProgress } from "../../primitives/getForwardProgress/getForwardProgress";
import { MAP_CUES } from "./mapCues";
import type { VideoMotion } from "../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";

/** What the colors on the map stand for, and how much of them is left. */
export type MapMeasure = {
  id: "count" | "normalized";
  opacity: number;
};

/**
 * The measure that the zones and their scale show together. Both read it, so
 * a color is never on the map without the scale it belongs to. Undefined
 * between the two measures, when only the outlines are left.
 */
export function getMeasureFromFrame({
  frame,
  motion,
}: Readonly<{ frame: number; motion: VideoMotion }>): MapMeasure | undefined {
  if (frame >= MAP_CUES.rates) {
    return { id: "normalized", opacity: 1 };
  }
  const { countsLeave, countsGone } = MAP_CUES;
  const from = countsLeave - 1;
  const opacity =
    1 -
    getForwardProgress({
      frame,
      from,
      to: Math.min(from + motion.reveal.duration, countsGone),
      easing: motion.dissolve.easing,
    });
  return opacity > 0 ? { id: "count", opacity } : undefined;
}
