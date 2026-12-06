import { FitText } from "../../primitives/FitText/FitText";
import { PopulationLegendValue } from "./PopulationLegendValue";
import type { Input } from "./PopulationNormalizedMap.schema";
import type { ReactNode } from "react";

type Props = { input: Input; isNormalized: boolean };

function _getFixedLabels(input: Input) {
  return [
    [
      input.copy.records,
      40,
      500,
      580,
      12,
      1,
      "copy.records",
      ["copy", "records"],
    ],
    [
      input.copy.population,
      40,
      539,
      580,
      12,
      1,
      "copy.population",
      ["copy", "population"],
    ],
    [input.copy.per, 660, 510, 290, 12, 3, "copy.per", ["copy", "per"]],
    [input.periodLabel, 40, 578, 600, 12, 1, "periodLabel", ["periodLabel"]],
    [
      String(input.rateBase),
      660,
      578,
      250,
      14,
      1,
      "legend.rateBase",
      ["rateBase"],
    ],
  ] as const;
}

function _getChangingLabels(input: Input) {
  return [
    {
      states: [
        { text: input.copy.countLegend, fieldPath: ["copy", "countLegend"] },
        {
          text: input.copy.normalizedLegend,
          fieldPath: ["copy", "normalizedLegend"],
        },
      ],
      slotId: "copy.legend",
      x: 40,
      y: 82,
      width: 880,
      labelSize: 14,
    },
    {
      states: [
        {
          text: `0 – ${input.colorDomains.countMaximum}`,
          fieldPath: ["colorDomains", "countMaximum"],
        },
        {
          text: `0 – ${input.colorDomains.normalizedMaximum}`,
          fieldPath: ["colorDomains", "normalizedMaximum"],
        },
      ],
      slotId: "legend.maximum",
      x: 300,
      y: 112,
      width: 620,
      labelSize: 12,
    },
  ] as const;
}

/** Paints the legend captions and count and rate ranges in authored order. */
export function PopulationLegendCopy({
  input,
  isNormalized,
}: Readonly<Props>): ReactNode {
  return (
    <g>
      <FitText
        text={input.copy.context}
        x={40}
        y={36}
        width={880}
        fontSize={18}
        maxLines={2}
        normalizeWhitespace
        breakLongWords
        fit={{ slotId: "copy.context", fieldPath: ["copy", "context"] }}
      />
      {_getChangingLabels(input).map((label) => {
        return (
          <PopulationLegendValue
            key={label.slotId}
            isNormalized={isNormalized}
            {...label}
          />
        );
      })}
      {_getFixedLabels(input).map(
        ([text, x, y, width, fontSize, maxLines, slotId, fieldPath]) => {
          return (
            <FitText
              key={slotId}
              {...{ text, x, y, width, fontSize, maxLines }}
              normalizeWhitespace
              breakLongWords
              fit={{ slotId, fieldPath }}
            />
          );
        },
      )}
    </g>
  );
}
