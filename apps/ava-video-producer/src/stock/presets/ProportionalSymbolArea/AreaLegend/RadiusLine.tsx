import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { AREA_COMPARISON, AREA_LIST } from "../areaPlaces.constants";
import { AreaTag } from "../AreaTag";
import type { AreaPlan } from "../useAreaPlan/useAreaPlan";
import type { ReactNode } from "react";

/** One radius line with the number of its site. */
export function RadiusLine({
  sitePlan: { site, index },
  length,
  paint,
  tagSize,
}: Readonly<
  Pick<AreaPlan, "paint" | "tagSize"> & {
    sitePlan: AreaPlan["sites"][number];
    length: number;
  }
>): ReactNode {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const { lineX, lineY, lineStep } = AREA_COMPARISON;
  const y = lineY + index * lineStep;
  return (
    <g>
      <AreaTag
        text={`#${index + 1}`}
        x={AREA_LIST.x}
        y={y}
        anchor="start"
        fontSize={tagSize}
        fit={{ slotId: `legend.radius.${index}`, fieldPath: ["sites", index] }}
      />
      {length > 0 ? (
        <g data-radius-line={site.id}>
          <SteadyShape
            shape={{
              kind: "line",
              x1: lineX,
              y1: y,
              x2: lineX + length,
              y2: y,
            }}
            profile={sketch.shape}
            stroke={paint.accent}
            strokeWidth={paint.lineWidth}
          />
        </g>
      ) : undefined}
    </g>
  );
}
