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
        <path
          data-radius-line={site.id}
          d={`M${lineX} ${y} h${length}`}
          fill="none"
          stroke={paint.accent}
          strokeWidth={paint.lineWidth}
        />
      ) : undefined}
    </g>
  );
}
