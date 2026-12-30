import { getLandingEasingFromCurve } from "../../primitives/getLandingEasingFromCurve/getLandingEasingFromCurve";
import { getSteadyProgress } from "../../primitives/getSteadyProgress/getSteadyProgress";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { HABITAT_CUES } from "./habitatCues.constants";

/** How far each move has come, from 0 to 1. */
export type HabitatState = {
  /** The hand, from the planner's side to the control. */
  reach: number;
  /** The strip, from its first patch to its second. */
  laid: number;
  /** The deck, from the ground to its place over the road. */
  raised: number;
  /** The strip's land, from the other land to the habitat. */
  moved: number;
  /** What travels along the strip. */
  travel: number;
};

/** How long the moves take at the usual tempo, in frames. */
const USUAL = { laying: 26, rising: 20, moving: 14, travel: 24 };

/** The state of a frame. Each move lands on its cue at the latest. */
export function useHabitatState(frame: number): HabitatState {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const easing = getLandingEasingFromCurve(motion.travel.easing);
  const {
    reach,
    decided,
    laid,
    rise,
    raised,
    compare,
    travel,
    moved,
    settled,
  } = HABITAT_CUES;
  /** A move that takes its usual time, or less where its cue is near. */
  const getMoved = ({
    from,
    last,
    usual,
  }: Readonly<{ from: number; last: number; usual: number }>): number => {
    const to = Math.min(last, from + motion.scale(usual));
    return getSteadyProgress({ frame, from, to, easing });
  };
  return {
    reach: getSteadyProgress({ frame, from: reach, to: decided, easing }),
    laid: getMoved({ from: decided, last: laid, usual: USUAL.laying }),
    raised: getMoved({ from: rise, last: raised, usual: USUAL.rising }),
    moved: getMoved({ from: compare, last: moved, usual: USUAL.moving }),
    travel: getMoved({ from: travel, last: settled, usual: USUAL.travel }),
  };
}
