import { CohortRing } from "./CohortRing";
import { DOT_RADIUS } from "./DotMatrix.constants";
import { isDotFilled } from "./getCohortGeometryFromInput";
import type { Drawing } from "./DotMatrix.types";
import type { ReactNode } from "react";

type Props = Pick<Drawing, "cohort" | "frame" | "color" | "atomic" | "accent">;

/**
 * The cohort, one dot for each example. A selected dot is filled from one frame
 * to the next, never by half, and a hollow ring opens around it and clears.
 */
export function CohortDots({
  cohort,
  frame,
  color,
  atomic,
  accent,
}: Readonly<Props>): ReactNode {
  return (
    <>
      {cohort.dots.map((dot, index) => {
        const isFilled = isDotFilled({ dot, frame });
        return (
          <g key={index} data-cohort-dot={isFilled ? "filled" : "neutral"}>
            <circle
              cx={dot.x}
              cy={dot.y}
              r={DOT_RADIUS}
              fill={isFilled ? accent : color.inactive}
              fillOpacity={isFilled ? undefined : atomic.opacity["30"]}
            />
            <CohortRing {...{ dot, frame, accent }} />
          </g>
        );
      })}
    </>
  );
}
