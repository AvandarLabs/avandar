import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import { MeasurementDifference } from "./MeasurementDifference";
import type { Input } from "./PublicWorksMeasurementCheck.schema";
import type { ReactNode } from "react";

const MEASUREMENT_FITS = [
  { slotId: "labels.example", fieldPath: ["labels", "example"] },
  { slotId: "labels.specification", fieldPath: ["labels", "specification"] },
  { slotId: "specification.label", fieldPath: ["specification", "label"] },
  { slotId: "specification.length", fieldPath: ["specification", "length"] },
  { slotId: "specification.unit", fieldPath: ["specification", "unit"] },
  { slotId: "labels.observation", fieldPath: ["labels", "observation"] },
  { slotId: "observation.label", fieldPath: ["observation", "label"] },
  { slotId: "observation.length", fieldPath: ["observation", "length"] },
  {
    slotId: "observation.sourceLabel",
    fieldPath: ["observation", "sourceLabel"],
  },
  { slotId: "observers.0.label", fieldPath: ["observers", 0, "label"] },
  { slotId: "observers.1.label", fieldPath: ["observers", 1, "label"] },
];

type Props = { input: Input; frame: number };
/**
 * Supplied labels retain one unit and the signed observed-minus-promised value.
 */
export function MeasurementCaptions({
  input,
  frame,
}: Readonly<Props>): ReactNode {
  return (
    <g>
      <LabelSlots
        fits={MEASUREMENT_FITS}
        labels={[
          [input.labels.example, 48, 40, 864, 16, 2],
          [input.labels.specification, 48, 80, 410, 16, 3],
          [input.specification.label, 48, 145, 410, 16, 3],
          [String(input.specification.length), 48, 219, 410, 20, 1],
          [input.specification.unit, 48, 245, 410, 14, 3],
          [input.labels.observation, 505, 80, 410, 16, 3],
          [input.observation.label, 505, 145, 410, 16, 3],
          [String(input.observation.length), 505, 219, 410, 20, 1],
          [input.observation.sourceLabel, 505, 245, 410, 12, 2],
          [input.observers[0].label, 100, 485, 335, 14, 3],
          [input.observers[1].label, 550, 485, 335, 14, 3],
        ]}
      />
      {input.showDifference ? (
        <MeasurementDifference {...{ input, frame }} />
      ) : undefined}
    </g>
  );
}
