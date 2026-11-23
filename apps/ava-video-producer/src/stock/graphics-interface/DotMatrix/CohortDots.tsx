import { ChartText } from "../../graphics-charts/ChartText";
import { getChartSlot } from "../../presets/legacy/getChartTextSlot";
import { FILL_AT } from "./DotMatrix.constants";
import type { Drawing } from "./DotMatrix.types";
import type { ReactNode } from "react";

type Props = Drawing;

/** Renders the cohort dots layer for DotMatrix. */
export function CohortDots(props: Readonly<Props>): ReactNode {
  return (
    <>
      <ChartText slot={getChartSlot(props.textSlots, "heading")} role="title">
        {props.input.heading}
      </ChartText>
      {props.cohort.dots.map((dot, index) => {
        const t = dot.selected
          ? props.motion.ramp(props.frame, FILL_AT + index, props.motion.chip)
          : 0;
        return (
          <g key={index}>
            <circle
              cx={dot.x}
              cy={dot.y}
              r={8}
              fill={props.color.inactive}
              fillOpacity={props.atomic.opacity["30"]}
            />
            {dot.selected ? (
              <circle
                cx={dot.x}
                cy={dot.y}
                r={8}
                fill={props.accent}
                opacity={t}
              />
            ) : null}
          </g>
        );
      })}
    </>
  );
}
