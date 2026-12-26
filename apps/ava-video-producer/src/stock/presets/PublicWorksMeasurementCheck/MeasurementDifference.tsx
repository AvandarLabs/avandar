import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { Input } from "./PublicWorksMeasurementCheck.schema";
import type { ReactNode } from "react";

type Props = { input: Input; frame: number };

/** Paints the signed observed-minus-promised measurement. */
export function MeasurementDifference({
  input,
  frame,
}: Readonly<Props>): ReactNode {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const difference = Number(
    (input.observation.length - input.specification.length).toPrecision(12),
  );
  return (
    <g opacity={motion.reveal(frame, 108)}>
      <LabelSlots
        fits={[
          {
            slotId: "labels.difference",
            fieldPath: ["labels", "difference"],
          },
          {
            slotId: "measurement.difference",
            fieldPath: ["observation", "length"],
          },
        ]}
        labels={[
          [input.labels.difference, 48, 556, 410, 14, 3],
          [
            `${difference > 0 ? "+" : ""}${difference} ${input.specification.unit}`,
            505,
            556,
            410,
            14,
            3,
          ],
        ]}
      />
    </g>
  );
}
