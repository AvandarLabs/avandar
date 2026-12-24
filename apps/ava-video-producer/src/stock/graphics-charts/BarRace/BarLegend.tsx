import { BarGlyph } from "./BarGlyph";
import { BarLegendLabel } from "./BarLegendLabel";
import type { BarColors, RaceBar } from "./BarRace.types";
import type { ReactNode } from "react";

type Props = { bars: readonly RaceBar[]; colors: readonly BarColors[] };

/** The bars' marks and names side by side under the chart. */
export function BarLegend({ bars, colors }: Readonly<Props>): ReactNode {
  return bars.map((bar, barIndex) => {
    return (
      <g key={barIndex}>
        <BarGlyph
          place="legend"
          barIndex={barIndex}
          x={72 + barIndex * 216}
          y={546}
          color={colors[barIndex].mark}
        />
        <BarLegendLabel barIndex={barIndex} label={bar.label} />
      </g>
    );
  });
}
