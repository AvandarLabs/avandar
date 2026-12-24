import { Motion } from "../../../motion";
import { ROW } from "./BarRace.constants";
import type { RaceBar, RaceProgress } from "./BarRace.types";

/** A bar's value and the top of its row at one moment. */
export type BarPose = Readonly<{ value: number; y: number }>;

/**
 * The one place a bar's value and row come from. The drawing, the text fit
 * and the tests all read it, so a painted number always belongs to the
 * painted length.
 */
export function getBarPoseFromProgress({
  t,
  enter,
  bar,
}: Readonly<RaceProgress & { bar: RaceBar }>): BarPose {
  return {
    value: Motion.mix({ t, from: bar.start, to: bar.end }) * enter,
    y: ROW.top + Motion.mix({ t, from: bar.from, to: bar.to }) * ROW.pitch,
  };
}
