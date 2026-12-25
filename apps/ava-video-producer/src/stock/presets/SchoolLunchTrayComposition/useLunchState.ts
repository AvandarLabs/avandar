import { Motion } from "../../../motion";
import { getLandingEasingFromCurve } from "../../primitives/getLandingEasingFromCurve/getLandingEasingFromCurve";
import { getSteadyProgress } from "../../primitives/getSteadyProgress/getSteadyProgress";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getServingFrames, LUNCH_CUES } from "./lunchCues.constants";
import { LUNCH_PLACES } from "./lunchPlaces.constants";

/** One component on its way to all trays that get it. */
export type Serving = {
  /** Whether the component is on its way. */
  isUnderway: boolean;
  /** Whether it is on the trays. */
  hasLanded: boolean;
  /** How far above its place the food is. */
  foodRise: number;
  /** The spoon: with the food until it lands, then on its way back. */
  spoon?: { rise: number; opacity: number };
};

/** What every part of the picture reads of a frame. */
export type LunchState = {
  servings: Serving[];
  trayY: number;
  isMissingShown: boolean;
  isTallyShown: boolean;
};

/** How long a spoon takes to leave, and trays to move up, at usual tempo. */
const DURATION = { leave: 7, settle: 16 };

/** One component on a frame. `leaving` is how long its spoon takes to go. */
function _getServing({
  frame,
  index,
  leaving,
  easing,
}: Readonly<{
  frame: number;
  index: number;
  leaving: number;
  easing: (progress: number) => number;
}>): Serving {
  const { drop } = LUNCH_PLACES;
  const { start, contact } = getServingFrames(index);
  const isUnderway = frame >= start && frame < contact;
  const hasLanded = frame >= contact;
  const t = getSteadyProgress({ frame, from: start, to: contact, easing });
  const away = getSteadyProgress({
    frame,
    from: contact,
    to: contact + leaving,
    easing,
  });
  const foodRise = Motion.mix({ t, from: drop, to: 0 });
  return {
    isUnderway,
    hasLanded,
    foodRise,
    spoon:
      isUnderway || (hasLanded && away < 1)
        ? { rise: foodRise + away * drop, opacity: 1 - away }
        : undefined,
  };
}

/** The state of a frame. Everything lands on its own cue in every theme. */
export function useLunchState({
  frame,
  numComponents,
}: Readonly<{ frame: number; numComponents: number }>): LunchState {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const easing = getLandingEasingFromCurve(motion.travel.easing);
  const { tray } = LUNCH_PLACES;
  const { settle, tally, turn } = LUNCH_CUES;
  const leaving = Math.min(turn - 1, motion.scale(DURATION.leave));
  const settling = Math.min(tally - settle, motion.scale(DURATION.settle));
  const servings = Array.from({ length: numComponents }, (_, index) => {
    return _getServing({ frame, index, leaving, easing });
  });
  return {
    servings,
    trayY: Motion.mix({
      t: getSteadyProgress({
        frame,
        from: settle,
        to: settle + settling,
        easing,
      }),
      from: tray.waiting,
      to: tray.top,
    }),
    isMissingShown: frame >= settle,
    isTallyShown: frame >= tally,
  };
}
