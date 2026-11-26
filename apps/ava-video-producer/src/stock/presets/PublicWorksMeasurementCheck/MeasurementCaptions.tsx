import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { MeasurementCheckedLabel } from "./MeasurementCheckedLabel";
import type { Input } from "./PublicWorksMeasurementCheck.schema";
import type { ReactNode } from "react";

type Props = { input: Input; frame: number };

const BASE_SLOT_IDS = [
  "labels.example",
  "labels.specification",
  "specification.label",
  "specification.length",
  "specification.unit",
  "labels.observation",
  "observation.label",
  "observation.length",
  "observation.sourceLabel",
  "observers.0.label",
  "observers.1.label",
] as const;

/**
 * Supplied labels retain one unit and the signed observed-minus-promised value.
 */
export function MeasurementCaptions({
  input,
  frame,
}: Readonly<Props>): ReactNode {
  const motion = GraphicThemeHooks.useGraphicMotion();
  return (
    <g>
      <g>
        {BASE_SLOT_IDS.map((slotId) => {
          return <MeasurementCheckedLabel key={slotId} slotId={slotId} />;
        })}
      </g>
      {input.showDifference ? (
        <g opacity={motion.reveal(frame, 108)}>
          <g>
            <MeasurementCheckedLabel slotId="labels.difference" />
            <MeasurementCheckedLabel slotId="difference.value" />
          </g>
        </g>
      ) : undefined}
    </g>
  );
}
