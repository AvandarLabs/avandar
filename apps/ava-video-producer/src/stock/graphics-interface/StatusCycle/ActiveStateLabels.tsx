import { ChartText } from "../../graphics-charts/ChartText";
import { getChartSlot } from "../../presets/legacy/getChartTextSlot";
import type { Drawing } from "./StatusCycle.types";
import type { ReactNode } from "react";

type Props = Drawing;

/** Renders the active state labels layer for StatusCycle. */
export function ActiveStateLabels(props: Readonly<Props>): ReactNode {
  return (
    <>
      {props.states.map((state, i) => {
        const opacity =
          props.motion.ramp(props.frame, state.at, props.motion.chip) *
          (i < props.states.length - 1
            ? 1 -
              props.motion.ramp(
                props.frame,
                props.states[i + 1].at,
                props.motion.chip,
              )
            : 1);
        return (
          <g key={state.label} opacity={opacity}>
            <ChartText
              slot={getChartSlot(props.textSlots, `states.${i}.label`)}
              role="title"
              fill={
                i === props.states.length - 1 ? props.accent : props.color.text
              }
            >
              {state.label}
            </ChartText>
            <ChartText
              slot={getChartSlot(props.textSlots, `states.${i}.detail`)}
              role="label"
              fill={props.color.textMuted}
            >
              {state.detail}
            </ChartText>
          </g>
        );
      })}
    </>
  );
}
