import { FitText } from "../../../primitives/FitText/FitText";
import { GlobeContext } from "./GlobeContext";
import type { Input } from "../EnvironmentalObservationGaps.schema";
import type { ReactNode } from "react";
/** Inputs for ObservationContext. */
type Props = { input: Input };

function _getContextLabels(input: Input) {
  return [
    {
      text: input.metric.label,
      fit: { slotId: "metric.label", fieldPath: ["metric", "label"] },
      x: 32,
      y: 27,
      width: 300,
    },
    {
      text: input.metric.unit,
      fit: { slotId: "metric.unit", fieldPath: ["metric", "unit"] },
      x: 350,
      y: 27,
      width: 150,
    },
    {
      text: input.metric.periodLabel,
      fit: {
        slotId: "metric.periodLabel",
        fieldPath: ["metric", "periodLabel"],
      },
      x: 520,
      y: 27,
      width: 408,
    },
    {
      text: input.copy.map,
      fit: { slotId: "copy.map", fieldPath: ["copy", "map"] },
      x: 270,
      y: 83,
      width: 650,
    },
  ];
}

/**
 * Pinned continental geometry provides context without locating the detached
 * tile.
 */
export function ObservationContext({ input }: Readonly<Props>): ReactNode {
  const labels = _getContextLabels(input);
  return (
    <g>
      {labels.map(({ text, x, y, width, fit }) => {
        return (
          <FitText
            key={fit.slotId}
            fit={fit}
            text={text}
            x={x}
            y={y}
            width={width}
            fontSize={12}
            maxLines={3}
            breakLongWords
            normalizeWhitespace
          />
        );
      })}
      {input.context === "globe-and-schematic-tile" ? (
        <GlobeContext />
      ) : undefined}
    </g>
  );
}
