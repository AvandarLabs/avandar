import { Motion } from "../../../motion";
import { getLandingEasingFromCurve } from "../../primitives/getLandingEasingFromCurve/getLandingEasingFromCurve";
import { getSteadyProgress } from "../../primitives/getSteadyProgress/getSteadyProgress";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { EXPERIMENT_CUES, getLandingFrame } from "./experimentCues.constants";
import { EXPERIMENT_PLACES } from "./experimentPlaces.constants";
import { getRulerX } from "./getRulerX";
import type { Input } from "./SharedExperimentPredictions.schema";

/** Where one learner's flag is. */
export type PredictionWalk = {
  /** The pole of the flag. */
  x: number;
  /** The place of the prediction on the ruler. */
  targetX: number;
  isWalking: boolean;
  hasLanded: boolean;
};

/** What every part of the picture reads of a frame. */
export type ExperimentState = {
  walks: PredictionWalk[];
  /** The ball on the ramp, from 0 to 1. */
  descent: number;
  /** The ball on the ruler, as a share of the observed distance. */
  roll: number;
  observedX: number;
  hasStopped: boolean;
};

/** How long a learner walks at the usual tempo. */
const WALK = 12;
/** The share of the travel curve at which the ball leaves the ramp. */
const HALF = 0.5;

type Curve = (progress: number) => number;

/** One half of a curve, from 0 to 1. The two halves join at one speed. */
function _getHalfOfCurve({
  curve,
  half,
}: Readonly<{ curve: Curve; half: "first" | "second" }>): Curve {
  const middle = curve(HALF);
  // A curve that is flat on one side of its middle has no half to give.
  if (middle <= 0 || middle >= 1) {
    return curve;
  }
  return half === "first"
    ? (progress) => {
        return curve(progress * HALF) / middle;
      }
    : (progress) => {
        return (curve(HALF + progress * HALF) - middle) / (1 - middle);
      };
}

/**
 * The ball gathers speed down the ramp and loses it on the ruler. One that
 * does not get past zero takes all of its time for the ramp.
 */
function _getBallProgress({
  curve,
  frame,
  isStaying,
}: Readonly<{ curve: Curve; frame: number; isStaying: boolean }>): Pick<
  ExperimentState,
  "descent" | "roll"
> {
  const { release, join, stop } = EXPERIMENT_CUES;
  if (isStaying) {
    const descent = getSteadyProgress({
      frame,
      from: release,
      to: stop,
      easing: curve,
    });
    return { descent, roll: descent === 1 ? 1 : 0 };
  }
  return {
    descent: getSteadyProgress({
      frame,
      from: release,
      to: join,
      easing: _getHalfOfCurve({ curve, half: "first" }),
    }),
    roll: getSteadyProgress({
      frame,
      from: join,
      to: stop,
      easing: _getHalfOfCurve({ curve, half: "second" }),
    }),
  };
}

/** The state of a frame. Every step lands on its own cue in every theme. */
export function useExperimentState({
  frame,
  input: { learners, observationDistance, track },
}: Readonly<{ frame: number; input: Input }>): ExperimentState {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const curve = getLandingEasingFromCurve(motion.travel.easing);
  const { maximum } = track;
  const walks = learners.map(({ predictionDistance }, index) => {
    const landing = getLandingFrame(index);
    const from = Math.max(EXPERIMENT_CUES.setOut, landing - motion.scale(WALK));
    const targetX = getRulerX({ distance: predictionDistance, maximum });
    const t = getSteadyProgress({ frame, from, to: landing, easing: curve });
    return {
      x: Motion.mix({ t, from: EXPERIMENT_PLACES.start, to: targetX }),
      targetX,
      isWalking: frame > from && frame < landing,
      hasLanded: frame >= landing,
    };
  });
  return {
    walks,
    ..._getBallProgress({ curve, frame, isStaying: observationDistance === 0 }),
    observedX: getRulerX({ distance: observationDistance, maximum }),
    hasStopped: frame >= EXPERIMENT_CUES.stop,
  };
}
