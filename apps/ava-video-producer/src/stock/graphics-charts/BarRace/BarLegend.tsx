import { getContentColorFromValue } from "../../theme/getContentColorFromValue/getContentColorFromValue";
import { BarLegendLabel } from "./BarLegendLabel";
import type { BarLegendData } from "./BarRace.types";
import type { ReactNode } from "react";

type Props = BarLegendData;

/** Renders the bar legend layer for BarRace. */
export function BarLegend(options: Readonly<Props>): ReactNode {
  return (
    <>
      {options.input.showLegend
        ? options.bars.map((bar, barIndex) => {
            return (
              <g key={bar.label}>
                <circle
                  cx={72 + barIndex * 216}
                  cy={546}
                  r={5}
                  fill={
                    barIndex === 0
                      ? options.accent
                      : getContentColorFromValue({
                          value: bar.color,
                          options: {
                            tokens: options.tokens,
                            accent: options.accent,
                          },
                        })
                  }
                />
                <BarLegendLabel barIndex={barIndex} label={bar.label} />
              </g>
            );
          })
        : null}
    </>
  );
}
