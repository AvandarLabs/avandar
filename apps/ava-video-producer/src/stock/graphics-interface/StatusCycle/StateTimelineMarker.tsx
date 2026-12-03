import { ChartText } from "../../graphics-charts/ChartText";
import { getChartSlot } from "../../presets/legacy/getChartTextSlot";
import { SketchedShape } from "../../primitives/SketchedShape";
import { getStatusTimelineGeometry } from "./getStatusTimelineGeometry";
import type { Drawing } from "./StatusCycle.types";
import type { ReactNode } from "react";

type Props = Drawing & { state: Drawing["states"][number]; stateIndex: number };

/** Renders the state timeline marker layer for StatusCycle. */
export function StateTimelineMarker(props: Readonly<Props>): ReactNode {
  const geometry = getStatusTimelineGeometry(props.stateIndex);
  return (
    <g key={props.state.label}>
      <circle
        cx={geometry.circleX}
        cy={511}
        r={4}
        fill={props.accent}
        fillOpacity={
          props.atomic.opacity["20"] +
          props.motion.ramp(props.frame, props.state.at, props.motion.chip) *
            props.atomic.opacity["80"]
        }
      />
      <ChartText
        slot={getChartSlot(
          props.textSlots,
          `states.${props.stateIndex}.timeline`,
        )}
        role="secondary"
      >
        {props.state.label}
      </ChartText>
      {props.stateIndex < props.states.length - 1 ? (
        <SketchedShape
          shape={{
            kind: "path",
            d: `M${geometry.connectorX} 511 h90`,
          }}
          profile={props.sketch.shape}
          stroke={props.color.line}
          strokeWidth={props.shapes.stroke(props.stroke.hairline)}
        />
      ) : null}
    </g>
  );
}
