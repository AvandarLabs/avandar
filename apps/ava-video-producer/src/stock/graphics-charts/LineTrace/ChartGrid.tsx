import { getChartSlot } from "../../presets/legacy/getChartTextSlot";
import { SketchedShape } from "../../primitives/SketchedShape";
import { ChartText } from "../ChartText";
import type { Drawing } from "./LineTrace.types";
import type { ReactNode } from "react";

type Props = Drawing;

/** Renders the chart grid layer for LineTrace. */
export function ChartGrid({
  textSlots,
  input,
  sketch,
  color,
  atomic,
  shapes,
  stroke,
}: Readonly<Props>): ReactNode {
  return (
    <>
      <ChartText role="title" slot={getChartSlot(textSlots, "heading")}>
        {input.heading}
      </ChartText>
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
            <ChartText
              role="pill"
              slot={getChartSlot(textSlots, `ticks.${value}`)}
            >
              {value}
            </ChartText>
          </g>
        );
      })}
    </>
  );
}
