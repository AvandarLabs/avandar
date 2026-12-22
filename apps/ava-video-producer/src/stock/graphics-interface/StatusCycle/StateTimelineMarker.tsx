import { Text } from "../../graphics-common/Text";
import { SketchedShape } from "../../primitives/SketchedShape";
import type { Drawing } from "./StatusCycle.types";
import type { ReactNode } from "react";

type Props = Drawing & {
  state: Drawing["input"]["states"][number];
  stateIndex: number;
};

function _getCurrentMarkerOpacity(props: Readonly<Props>): number {
  const emphasis = props.motion.ramp(
    props.frame,
    props.state.at,
    props.motion.chip,
    props.motion.reveal.easing,
  );
  return props.atomic.opacity["80"] + props.atomic.opacity["20"] * emphasis;
}

/** Renders the state timeline marker layer for StatusCycle. */
export function StateTimelineMarker(props: Readonly<Props>): ReactNode {
  const x = 252 + props.stateIndex * 230;
  const isCurrent = props.stateIndex === props.activeIndex;
  return (
    <g aria-current={isCurrent ? "step" : undefined}>
      {isCurrent ? (
        <polygon
          points={`${x},505 ${x + 6},511 ${x},517 ${x - 6},511`}
          fill={props.accent}
          fillOpacity={_getCurrentMarkerOpacity(props)}
        />
      ) : (
        <circle cx={x} cy={511} r={4} fill={props.color.inactive} />
      )}
      <Text
        role="secondary"
        x={268 + props.stateIndex * 230}
        y={516}
        fit={{
          slotId: `timeline.${props.stateIndex}.label`,
          fieldPath: ["states", props.stateIndex, "label"],
        }}
      >
        {props.state.label}
      </Text>
      {props.stateIndex < props.input.states.length - 1 ? (
        <SketchedShape
          shape={{
            kind: "path",
            d: `M${352 + props.stateIndex * 230} 511 h90`,
          }}
          profile={props.sketch.shape}
          stroke={props.color.line}
          strokeWidth={props.shapes.stroke(props.stroke.hairline)}
        />
      ) : null}
    </g>
  );
}
