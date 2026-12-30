import { QUANTITY_COPY } from "../ContourLabel/contourCopy.constants";
import { ContourLabel } from "../ContourLabel/ContourLabel";
import type { Input } from "../ContourSedimentRetention.schema";
import type { ReactNode } from "react";

type Props = Pick<Input, "sediment" | "copy">;

const BALANCE_FIELD = ["sediment"];

/** The three masses in one line, once each has been shown on its own. */
export function SedimentBalance({
  sediment,
  copy,
}: Readonly<Props>): ReactNode {
  const { mobilizedKg, retainedKg } = sediment;
  const exportedKg = mobilizedKg - retainedKg;
  return (
    <g data-exported="quantity" data-quantity={exportedKg}>
      <ContourLabel
        slotId="sediment.balance"
        fieldPath={BALANCE_FIELD}
        text={`${mobilizedKg} = ${retainedKg} + ${exportedKg} ${copy.unit}`}
        place={QUANTITY_COPY.balance}
      />
    </g>
  );
}
