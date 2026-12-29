import { Motion } from "../../../motion";
import { getSteadyProgress } from "../../primitives/getSteadyProgress/getSteadyProgress";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getEndX } from "./getEndX";
import { ZERO_X } from "./measurementLayout.constants";
import type { Input } from "./PublicWorksMeasurementCheck.schema";

/** The first frame of the pull, and the most frames it takes. */
const PULL = { from: 36, frames: 72 };
/** Digits that a difference of two lengths keeps, to drop rounding noise. */
const DIFFERENCE_DIGITS = 12;

/** The one measurement that every part of the picture is drawn from. */
export type Measurement = {
  promisedX: number;
  observedX: number;
  /** Where the pulled end of the tape is. */
  tapeX: number;
  /** The frame the tape reaches the end of the structure on. */
  arrival: number;
  /** Observed minus promised. */
  difference: number;
};

/**
 * Where the lengths end, and how far the tape has been pulled. A slow theme
 * has the same frames for the pull, so the result is held equally long.
 */
export function useMeasurement({
  frame,
  input: { specification, observation },
}: Readonly<{ frame: number; input: Input }>): Measurement {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const arrival = PULL.from + Math.min(PULL.frames, motion.scale(PULL.frames));
  const observedX = getEndX(observation.length);
  return {
    arrival,
    observedX,
    promisedX: getEndX(specification.length),
    tapeX: Motion.mix({
      t: getSteadyProgress({
        frame,
        from: PULL.from,
        to: arrival,
        easing: motion.travel.easing,
      }),
      from: ZERO_X,
      to: observedX,
    }),
    difference: Number(
      (observation.length - specification.length).toPrecision(
        DIFFERENCE_DIGITS,
      ),
    ),
  };
}
