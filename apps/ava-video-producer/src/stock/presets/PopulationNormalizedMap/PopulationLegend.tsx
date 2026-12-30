import { LegendScale } from "./LegendScale";
import { PopulationLegendValue } from "./PopulationLegendValue";
import { RateUnit } from "./RateUnit";
import type { MapMeasure } from "./getMeasureFromFrame";
import type { Input } from "./PopulationNormalizedMap.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  accent: string;
  measure: MapMeasure | undefined;
};

/** The texts that a scale shows for either measure, each in one place. */
function _getChangingLabels({ copy, colorDomains }: Input) {
  return [
    {
      states: [
        { text: copy.countLegend, fieldPath: ["copy", "countLegend"] },
        {
          text: copy.normalizedLegend,
          fieldPath: ["copy", "normalizedLegend"],
        },
      ],
      slotId: "copy.legend",
      x: 40,
      y: 82,
      width: 880,
      step: "xs",
      bottom: 94,
    },
    {
      states: [
        {
          text: `0 – ${colorDomains.countMaximum}`,
          fieldPath: ["colorDomains", "countMaximum"],
        },
        {
          text: `0 – ${colorDomains.normalizedMaximum}`,
          fieldPath: ["colorDomains", "normalizedMaximum"],
        },
      ],
      slotId: "legend.maximum",
      x: 300,
      y: 110,
      width: 620,
      step: "3xs",
      bottom: 114,
    },
  ] as const;
}

/** The scale of the measure on the map. Without a measure there is none. */
export function PopulationLegend({
  input,
  accent,
  measure,
}: Readonly<Props>): ReactNode {
  if (!measure) {
    return null;
  }
  const isNormalized = measure.id === "normalized";
  const { countMaximum, normalizedMaximum } = input.colorDomains;
  return (
    <g
      data-legend-measure={measure.id}
      data-legend-maximum={isNormalized ? normalizedMaximum : countMaximum}
      opacity={measure.opacity}
    >
      <LegendScale accent={accent} />
      {_getChangingLabels(input).map((label) => {
        return (
          <PopulationLegendValue
            key={label.slotId}
            isNormalized={isNormalized}
            {...label}
          />
        );
      })}
      {isNormalized ? <RateUnit input={input} /> : undefined}
    </g>
  );
}
