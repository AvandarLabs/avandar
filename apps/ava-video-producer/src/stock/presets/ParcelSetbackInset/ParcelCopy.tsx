import { ParcelCheckedLabel } from "./ParcelCheckedLabel";
import type { Input } from "./ParcelSetbackInset.schema";
import type { ReactNode } from "react";
/** Inputs for ParcelCopy. */
type Props = { input: Input };

/** Authored copy distinguishes geometric clearance from planning advice. */
export function ParcelCopy({ input }: Readonly<Props>): ReactNode {
  return (
    <g>
      <g>
        <ParcelCheckedLabel slotId="copy.context" text={input.copy.context} />
        <ParcelCheckedLabel slotId="copy.parcel" text={input.copy.parcel} />
        <ParcelCheckedLabel slotId="copy.envelope" text={input.copy.envelope} />
        <ParcelCheckedLabel
          slotId="copy.clearance"
          text={input.copy.clearance}
        />
        <ParcelCheckedLabel
          slotId="structure.label"
          text={input.structure.label}
        />
        <ParcelCheckedLabel slotId="setback" text={String(input.setback)} />
        <ParcelCheckedLabel slotId="copy.unit" text={input.copy.unit} />
      </g>
      {input.showDimensions ? (
        <g>
          <ParcelCheckedLabel
            slotId="structure.dimensions"
            text={`${input.structure.width} × ${input.structure.height}`}
          />
        </g>
      ) : undefined}
    </g>
  );
}
