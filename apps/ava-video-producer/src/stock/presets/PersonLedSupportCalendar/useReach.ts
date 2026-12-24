import { getLandingEasingFromCurve } from "../../primitives/getLandingEasingFromCurve/getLandingEasingFromCurve";
import { getSteadyProgress } from "../../primitives/getSteadyProgress/getSteadyProgress";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";

/** The frames between which a hand goes to the tab, and later goes back. */
type Reach = Readonly<{
  out: readonly [number, number];
  back: readonly [number, number];
}>;

/**
 * How far a hand has gone to the tab, from 0 at rest to 1 on the tab. It
 * gathers speed and slows down again both ways, as the visit does.
 */
export function useReach({
  frame,
  out,
  back,
}: Reach & Readonly<{ frame: number }>): number {
  const { travel } = GraphicThemeHooks.useGraphicMotion();
  const isBack = frame > back[0];
  const [from, to] = isBack ? back : out;
  const progress = getSteadyProgress({
    frame,
    from,
    to,
    easing: getLandingEasingFromCurve(travel.easing),
  });
  return isBack ? 1 - progress : progress;
}
