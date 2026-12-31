import { Tooltip } from "@avandar/ui";
import {
  FLAT_LABEL_OFFSET,
  LABEL_LINE_HEIGHT,
  SLANTED_LABEL_OFFSET,
} from "@/lib/ui/viz/axis/categoryAxis/categoryAxis.constants";
import { AXIS_TICK_FONT_SIZE } from "@/lib/ui/viz/ChartConstants";
import type { CategoryAxisLabel } from "@/lib/ui/viz/axis/categoryAxis/CategoryAxisLayout.types";
import type { SVGProps } from "react";

type Props = {
  /** Where the tick is, in the chart's coordinates. */
  x: number;
  y: number;

  /** Degrees to turn the label. `0` is flat. */
  angle: number;
  color: string;
  label: CategoryAxisLabel;

  /** Whether the SVG text inherits `direction: rtl`. */
  isRtl?: boolean;
};

function _makePositionProps({
  x,
  y,
  angle,
  isRtl,
}: Readonly<{
  x: number;
  y: number;
  angle: number;
  isRtl: boolean;
}>): SVGProps<SVGTextElement> {
  if (angle === 0) {
    return { y: y + FLAT_LABEL_OFFSET, textAnchor: "middle" };
  }
  const slantedY = y + SLANTED_LABEL_OFFSET;
  return {
    x,
    y: slantedY,
    dy: "0.35em",
    textAnchor: angle < 0 !== isRtl ? "end" : "start",
    transform: `rotate(${angle} ${x} ${slantedY})`,
  };
}

/**
 * One X axis label of a bar, line, area, or mixed chart, on one or more flat
 * lines or on one slanted line. A shortened label shows its full text on
 * hover.
 */
export function CategoryAxisTick({
  x,
  y,
  angle,
  color,
  label,
  isRtl = false,
}: Readonly<Props>): JSX.Element {
  const text = (
    <text
      className="recharts-cartesian-axis-tick-value"
      fill={color}
      fontSize={AXIS_TICK_FONT_SIZE}
      {..._makePositionProps({ x, y, angle, isRtl })}
    >
      {angle === 0
        ? label.lines.map((line, index) => {
            return (
              <tspan
                key={`${index}-${line}`}
                x={x}
                dy={index === 0 ? "0.71em" : LABEL_LINE_HEIGHT}
              >
                {line}
              </tspan>
            );
          })
        : label.lines}
    </text>
  );

  return label.isShortened ? (
    <Tooltip
      label={label.fullText}
      events={{ hover: true, focus: false, touch: true }}
    >
      {text}
    </Tooltip>
  ) : (
    text
  );
}
