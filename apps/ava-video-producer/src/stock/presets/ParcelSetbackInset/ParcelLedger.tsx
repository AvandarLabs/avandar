import { ParcelCheckedLabel } from "./ParcelCheckedLabel";
import { ParcelMeasurements } from "./ParcelMeasurements";
import type { Input } from "./ParcelSetbackInset.schema";
import type { ReactNode } from "react";
/** Inputs for ParcelLedger. */
type Props = { input: Input };

/**
 * Separate parcel rows retain original names and any exhausted inset outcome.
 */
export function ParcelLedger({ input }: Readonly<Props>): ReactNode {
  return (
    <g>
      {input.parcels.map((parcel, index) => {
        return (
          <g key={parcel.id}>
            <g>
              <ParcelCheckedLabel
                slotId={`parcels.${index}.label`}
                text={parcel.label}
              />
            </g>
            <ParcelMeasurements parcel={parcel} index={index} input={input} />
          </g>
        );
      })}
    </g>
  );
}
