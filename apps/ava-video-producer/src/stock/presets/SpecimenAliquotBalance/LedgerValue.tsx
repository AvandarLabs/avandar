import { AliquotVolume } from "./AliquotVolume";
import { ALIQUOT_COLUMNS } from "./useAliquotTypes";
import type { FitTextSize } from "../../primitives/FitText/wrapTextToLines";
import type { AnimatedVolume } from "./getAliquotAnimation";
import type { Input } from "./SpecimenAliquotBalance.schema";
import type { ReactNode } from "react";

/** Supplies the text owner and quantity for one ledger row. */
export type LedgerRow = {
  field: keyof Input["copy"];
  value: number | AnimatedVolume;
  fieldPath: ReadonlyArray<string | number>;
};

type Props = { row: LedgerRow; x: number; y: number; fontSize: FitTextSize };

/** Paints a static or animated number for AliquotLedger. */
export function LedgerValue({
  row: { field, value, fieldPath },
  ...placement
}: Readonly<Props>): ReactNode {
  return (
    <AliquotVolume
      {...placement}
      width={ALIQUOT_COLUMNS.ledgerValue.width}
      anchor="end"
      value={
        typeof value === "number"
          ? { text: String(value), witnesses: [String(value)] }
          : value
      }
      fit={{ slotId: `ledger.${field}`, fieldPath }}
    />
  );
}
