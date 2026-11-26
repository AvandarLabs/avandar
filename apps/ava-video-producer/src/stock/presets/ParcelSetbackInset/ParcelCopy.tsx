import { ParcelCheckedLabel } from "./ParcelCheckedLabel";
import type { Input } from "./ParcelSetbackInset.schema";
import type { ReactNode } from "react";
/** Inputs for ParcelCopy. */
type Props = { input: Input };

const COPY_SLOT_IDS = [
  "copy.context",
  "copy.parcel",
  "copy.envelope",
  "copy.clearance",
  "structure.label",
  "setback",
  "copy.unit",
] as const;

/** Authored copy distinguishes geometric clearance from planning advice. */
export function ParcelCopy({ input }: Readonly<Props>): ReactNode {
  return (
    <g>
      <g>
        {COPY_SLOT_IDS.map((slotId) => {
          return <ParcelCheckedLabel key={slotId} slotId={slotId} />;
        })}
      </g>
      {input.showDimensions ? (
        <g>
          <ParcelCheckedLabel slotId="structure.dimensions" />
        </g>
      ) : undefined}
    </g>
  );
}
