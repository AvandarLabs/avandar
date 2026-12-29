import { getCueProgress } from "../../primitives/CueFadeIn/getCueProgress/getCueProgress";
import { SteadyRect } from "../../primitives/SteadyShape/SteadyRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { AREA_CUES } from "./areaCues.constants";
import { AreaHeadings } from "./AreaHeadings";
import { AreaLegend } from "./AreaLegend/AreaLegend";
import { AREA_MAP } from "./areaPlaces.constants";
import { AreaSite } from "./AreaSite/AreaSite";
import { useAreaPlan } from "./useAreaPlan/useAreaPlan";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./ProportionalSymbolArea.schema";
import type { ReactNode } from "react";

type Props = GraphicProps & { input: Input };

/**
 * Equal unit tiles become equal parts of a circle at each fixed site, so a
 * value shows as an area. Two sites then compare by area and by radius.
 */
export function ProportionalSymbolArea({
  frame,
  input,
  accent,
}: Readonly<Props>): ReactNode {
  const { color } = GraphicThemeHooks.useGraphicTokens();
  const { reveal } = GraphicThemeHooks.useGraphicMotion();
  const plan = useAreaPlan({ input, accent });
  const opening = getCueProgress({
    frame,
    cue: 0,
    frames: reveal.duration,
    last: AREA_CUES.sites,
    easing: reveal.easing,
  });
  return (
    <g opacity={opening}>
      <AreaHeadings copy={input.copy} />
      <SteadyRect
        x={AREA_MAP.x}
        y={AREA_MAP.y}
        width={AREA_MAP.size}
        height={AREA_MAP.size}
        fill={color.surface}
        stroke={color.line}
        strokeWidth={plan.paint.outlineWidth}
      />
      {plan.sites.map((sitePlan) => {
        return (
          <AreaSite key={sitePlan.site.id} {...{ plan, sitePlan, frame }} />
        );
      })}
      <AreaLegend {...{ input, plan, frame }} />
    </g>
  );
}
