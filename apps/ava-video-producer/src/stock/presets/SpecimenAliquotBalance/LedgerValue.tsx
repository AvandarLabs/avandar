import { FitText } from "../../primitives/FitText/FitText";
import { AliquotVolume } from "./AliquotVolume";
import type { Input } from "./SpecimenAliquotBalance.schema";
import type { ReactNode } from "react";

/** Supplies the text owner and quantity for one ledger row. */
export type LedgerRow = {
  field: keyof Input["copy"];
  value: number;
  range?: readonly [number, number];
};

/** Paints a static or animated number in the volume ledger. */
export function LedgerValue({
  row,
  y,
}: Readonly<{ row: LedgerRow; y: number }>): ReactNode {
  const placement = {
    x: 740,
    y,
    width: 65,
    anchor: "end",
  } as const;
  const fittedSize = 18;
  const fit = {
    slotId: `ledger.${row.field}`,
    fieldPath:
      row.field === "parentVolume" ? ["parent", "volume"] : ["aliquots"],
  };
  return row.range ? (
    <AliquotVolume
      {...placement}
      fittedSize={fittedSize}
      value={row.value}
      range={row.range}
      fit={fit}
    />
  ) : (
    <FitText
      {...placement}
      fontSize={fittedSize}
      text={String(row.value)}
      maxLines={1}
      normalizeWhitespace
      fit={fit}
    />
  );
}
