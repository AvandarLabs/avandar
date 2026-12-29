import { getHillYFromX, HILL_SLANT } from "./getHillYFromX";
import { getSmoothStep } from "./getSmoothStep";
import { TREATMENT } from "./sedimentScene.constants";

/** How far the theme's lines ink past the edges they draw. */
export type LinePaint = {
  /** The hill's outline, measured straight up from its edge. */
  hill: number;
  /** The treatment's outline, on every side. */
  treatment: number;
  /** The dashed line at the exit, on either side. */
  exit: number;
  /** The sediment's own outline, on every side. */
  sediment: number;
};

/** Height of the sediment's underside over the canvas at one spot. */
export type SedimentLane = (x: number) => number;

/** Clear air between the treatment's top and the sediment passing over it. */
const CLEARANCE = 4;

/** The stretch over which the lane is off the slope. */
export const LANE_RISE = {
  /** Where it leaves the slope. */
  from: 420,
  /** Where it is back on it. */
  to: 660,
} as const;

/**
 * The one lane all moving sediment follows: along the slope, over the seated
 * treatment, and down to the flat ground past the exit. The sediment's own
 * outline runs on top of the hill's, so a theme with heavier lines lifts it.
 * Its rise comes from the treatment's inked top, not from the sediment's
 * thickness.
 */
export function getSedimentLaneFromPaint({
  hill,
  treatment,
  sediment,
}: Readonly<LinePaint>): SedimentLane {
  const reach = treatment + CLEARANCE;
  const left = TREATMENT.seated.x - reach;
  const right = TREATMENT.seated.x + TREATMENT.width + reach;
  // The hill is lowest under the downhill side, so that side sets the rise.
  const rise = getHillYFromX(right) - hill - (TREATMENT.seated.y - reach);
  return (x) => {
    const isBefore = x < TREATMENT.seated.x;
    const share = isBefore
      ? getSmoothStep({ value: x, from: LANE_RISE.from, to: left })
      : 1 - getSmoothStep({ value: x, from: right, to: LANE_RISE.to });
    return getHillYFromX(x) - hill - sediment * HILL_SLANT - rise * share;
  };
}
