import { CueFadeIn } from "../../../primitives/CueFadeIn/CueFadeIn";
import { getLandingEasingFromCurve } from "../../../primitives/getLandingEasingFromCurve/getLandingEasingFromCurve";
import { getSteadyProgress } from "../../../primitives/getSteadyProgress/getSteadyProgress";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { AREA_CUES } from "../areaCues.constants";
import { AREA_COMPARISON } from "../areaPlaces.constants";
import { RadiusLine } from "./RadiusLine";
import type { AreaPlan } from "../useAreaPlan/useAreaPlan";
import type { ReactNode } from "react";

type Props = { plan: AreaPlan; frame: number };

/**
 * The radiuses of the first two sites as two lines, both enlarged by the same
 * factor, so that their lengths compare as the radiuses on the map do.
 */
export function RadiusLines({
  plan: { sites, paint, tagSize },
  frame,
}: Readonly<Props>): ReactNode {
  const { travel } = GraphicThemeHooks.useGraphicMotion();
  const { lineWidth, mostEnlarged } = AREA_COMPARISON;
  const compared = sites.slice(0, 2);
  const longest = Math.max(compared[0].radius, compared[1].radius);
  const enlarged = Math.min(mostEnlarged, lineWidth / longest);
  const progress = getSteadyProgress({
    frame,
    from: AREA_CUES.radiusLines,
    to: AREA_CUES.radiusRatio,
    easing: getLandingEasingFromCurve(travel.easing),
  });
  return (
    <CueFadeIn
      frame={frame}
      cue={AREA_CUES.radiusLines}
      last={AREA_CUES.radiusRatio}
      step="press"
    >
      {compared.map((sitePlan) => {
        const length = sitePlan.radius * enlarged * progress;
        return (
          <RadiusLine
            key={sitePlan.site.id}
            {...{ sitePlan, length, paint, tagSize }}
          />
        );
      })}
    </CueFadeIn>
  );
}
