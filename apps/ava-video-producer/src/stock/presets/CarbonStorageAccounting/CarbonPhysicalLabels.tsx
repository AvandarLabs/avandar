import { CarbonCheckedFitText } from "./CarbonCheckedFitText";
import type { Input } from "./CarbonStorageAccounting.schema";
import type { ReactNode } from "react";

const PHYSICAL_SLOT_IDS = [
  "copy.air",
  "copy.capture",
  "capture.capturedTonnesCO2",
  "copy.capturedMassUnit",
  "copy.released",
  "capture.releasedTonnesCO2",
  "copy.releasedMassUnit",
  "copy.retained",
  "capture.retainedTonnesCO2",
  "copy.retainedMassUnit",
] as const;

type Props = { input: Input };
/** Full physical mass labels retain exact finite values and separate units. */
export function CarbonPhysicalLabels({
  input: _input,
}: Readonly<Props>): ReactNode {
  return (
    <g>
      {PHYSICAL_SLOT_IDS.map((slotId) => {
        return <CarbonCheckedFitText key={slotId} slotId={slotId} />;
      })}
    </g>
  );
}
