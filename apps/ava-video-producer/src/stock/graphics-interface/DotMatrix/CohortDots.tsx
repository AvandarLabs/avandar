import { ChartText } from "../../graphics-charts/ChartText";
import { getChartSlot } from "../../presets/legacy/getChartTextSlot";
import { FILL_AT } from "./DotMatrix.constants";
import type { Drawing } from "./DotMatrix.types";
import type { ReactNode } from "react";

type Props = Drawing;

/** Renders the cohort dots layer for DotMatrix. */
export function CohortDots({
  textSlots,
  input,
  cohort,
  motion,
  frame,
  color,
  atomic,
  accent,
}: Readonly<Props>): ReactNode {
  return (
    <>
      <ChartText slot={getChartSlot(textSlots, "heading")} role="title">
        {input.heading}
      </ChartText>
      {cohort.dots.map((dot, index) => {
        const t = dot.selected
          ? motion.ramp(frame, FILL_AT + index, motion.chip)
          : 0;
        return (
          <g key={index}>
            <circle
              cx={dot.x}
              cy={dot.y}
              r={8}
              fill={color.inactive}
              fillOpacity={atomic.opacity["30"]}
            />
            {dot.selected ? (
              <circle cx={dot.x} cy={dot.y} r={8} fill={accent} opacity={t} />
            ) : null}
          </g>
        );
      })}
    </>
  );
}
