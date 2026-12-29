import { getLandingEasingFromCurve } from "../../primitives/getLandingEasingFromCurve/getLandingEasingFromCurve";
import { getSteadyProgress } from "../../primitives/getSteadyProgress/getSteadyProgress";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { FRACTION_CUES } from "./fractionCues.constants";

/** How far each step has come, from 0 to 1, for all materials alike. */
export type FractionState = {
  /** The hands, from the learner's side to the material. */
  reach: number;
  /** The materials, from one whole to their equal parts. */
  divided: number;
  /** The fill of all chosen parts together. */
  choice: number;
  /** The desks, from their own places to the shared table. */
  gathered: number;
};

/** How long the hands take to let go at the usual tempo. */
const LETTING_GO = 7;

/** The state of a frame. Every step starts and lands on its own cue. */
export function useFractionState(frame: number): FractionState {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const easing = getLandingEasingFromCurve(motion.travel.easing);
  const { reach, divide, divided, choose, chosen, gather, gathered } =
    FRACTION_CUES;
  const getProgress = (span: { from: number; to: number }): number => {
    return getSteadyProgress({ ...span, frame, easing });
  };
  const released = getProgress({
    from: chosen,
    to: Math.min(gathered, chosen + motion.scale(LETTING_GO)),
  });
  return {
    reach: getProgress({ from: reach, to: divide }) * (1 - released),
    divided: getProgress({ from: divide, to: divided }),
    // An even pace gives every chosen part the same time.
    choice: Math.min(1, Math.max(0, (frame - choose) / (chosen - choose))),
    gathered: getProgress({ from: gather, to: gathered }),
  };
}
