import { FitText } from "../../primitives/FitText/FitText";
import { AliquotVolume } from "./AliquotVolume";
import type { AnimatedVolume } from "./getAliquotAnimation";
import type { Input } from "./SpecimenAliquotBalance.schema";
import type { ReactNode } from "react";

/** Supplies the text owner and quantity for one ledger row. */
export type LedgerRow = {
  field: keyof Input["copy"];
  value: number | AnimatedVolume;
  fieldPath: ReadonlyArray<string | number>;
};

type Props = { row: LedgerRow; x: number; y: number };

/** Paints a static or animated number for AliquotLedger. */
export function LedgerValue({ row, x, y }: Readonly<Props>): ReactNode {
  const placement = {
    x,
    y,
    width: 65,
    anchor: "end",
  } as const;
  const fittedSize = 18;
  const fit = {
    slotId: `ledger.${row.field}`,
    fieldPath: row.fieldPath,
  };
  return typeof row.value !== "number" ? (
    <AliquotVolume
      {...placement}
      fittedSize={fittedSize}
      value={row.value}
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
