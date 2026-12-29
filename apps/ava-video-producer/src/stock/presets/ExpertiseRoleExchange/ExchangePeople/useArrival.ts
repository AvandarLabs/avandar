import { getStepCue } from "../../../primitives/CueFadeIn/getStepCue/getStepCue";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { PEOPLE_CUE } from "../getExchangeSchedule";

/** When a person fades in, as `CueFadeIn` takes it. */
type Arrival = { cue: number; last: number; step: "reveal" };

/** The frame on which both people are there, however slow a theme is. */
const LAST = 32;

/**
 * Finds when a person arrives by their seat. `ExchangePeople` and
 * `ExchangeHands` both read it, so an arm fades in with its body.
 */
export function useArrival(): (index: number) => Arrival {
  const motion = GraphicThemeHooks.useGraphicMotion();
  return (index) => {
    const cue = getStepCue({
      cue: PEOPLE_CUE,
      end: LAST,
      index,
      numSteps: 2,
      needed: motion.reveal.duration,
      stagger: motion.stagger.list,
    });
    return { cue, last: LAST, step: "reveal" };
  };
}
