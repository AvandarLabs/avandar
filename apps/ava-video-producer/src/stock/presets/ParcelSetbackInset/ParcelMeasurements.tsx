import { ParcelCheckedLabel } from "./ParcelCheckedLabel";
import type { Input } from "./ParcelSetbackInset.schema";
import type { ReactNode } from "react";

type Props = { parcel: Input["parcels"][number]; index: number; input: Input };
/** Original and inset dimensions stay separate, with explicit empty results. */
export function ParcelMeasurements({
  parcel,
  index,
  input,
}: Readonly<Props>): ReactNode {
  const width = Math.max(0, parcel.width - 2 * input.setback);
  const height = Math.max(0, parcel.height - 2 * input.setback);
  return (
    <g>
      {input.showDimensions ? (
        <g>
          <ParcelCheckedLabel
            slotId={`parcels.${index}.originalDimensions`}
            text={`${parcel.width} × ${parcel.height}`}
          />
          <ParcelCheckedLabel
            slotId={`parcels.${index}.insetDimensions`}
            text={`${width} × ${height}`}
          />
        </g>
      ) : undefined}
      {width === 0 || height === 0 ? (
        <g>
          <ParcelCheckedLabel
            slotId={`parcels.${index}.empty`}
            text={input.copy.empty}
          />
        </g>
      ) : undefined}
    </g>
  );
}
