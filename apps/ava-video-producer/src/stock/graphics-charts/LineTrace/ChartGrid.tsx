import { Text } from "../../graphics-common/Text";
import { SketchedShape } from "../../primitives/SketchedShape";
import { HEADING_SIZE } from "./LineTrace.constants";
import type { Drawing } from "./LineTrace.types";
import type { ReactNode } from "react";

type Props = Pick<
  Drawing,
  "input" | "sketch" | "color" | "atomic" | "shapes" | "stroke"
>;

const HEADING_FIT = {
  slotId: "heading",
  fieldPath: ["heading"],
  width: 832,
  classicReference: { fontId: "arial", fontSize: 29, width: 832 },
} as const;

/** Renders the chart grid layer for LineTrace. */
export function ChartGrid({
  input,
  sketch,
  color,
  atomic,
  shapes,
  stroke,
}: Readonly<Props>): ReactNode {
  return (
    <>
      <Text role="title" x={64} y={111} size={HEADING_SIZE} fit={HEADING_FIT}>
        {input.heading}
      </Text>
      {[0, 25, 50, 75, 100].map((value) => {
        return (
          <g key={value}>
            <SketchedShape
              shape={{ kind: "path", d: `M121 ${458 - value * 3.1} H839` }}
              profile={sketch.shape}
              stroke={color.line}
              strokeOpacity={atomic.opacity["60"]}
              strokeWidth={shapes.stroke(stroke.hairline)}
            />
            <Text
              role="pill"
              x={99}
              y={463 - value * 3.1}
              anchor="end"
              fit={{ slotId: `ticks.${value}`, fieldPath: ["ticks", value] }}
            >
              {value}
            </Text>
          </g>
        );
      })}
    </>
  );
}
