import { OutreachCheckedLabel } from "./OutreachCheckedLabel";
import type { OutreachLedgerKey } from "./OutreachHouseholdRevisitsTextGeometry";
import type { ReactNode } from "react";

type Props = {
  ledgerKey: OutreachLedgerKey;
  index: number;
  label: string;
  value: number;
  color: string;
};

/** Renders one visible ledger count and caption column for `OutreachLedger`. */
export function OutreachLedgerRow({
  ledgerKey,
  index,
  label,
  value,
  color,
}: Readonly<Props>): ReactNode {
  const x = 45 + index * 150;
  return (
    <g>
      <OutreachCheckedLabel
        slotId={`ledger.${ledgerKey}.value`}
        text={String(value)}
        x={x}
        y={448}
        width={135}
        fontSize={20}
        maxLines={1}
        color={color}
        breakLongWords={false}
      />
      <OutreachCheckedLabel
        slotId={`copy.${ledgerKey}`}
        text={label}
        x={x}
        y={478}
        width={135}
        fontSize={12}
        maxLines={7}
        color={color}
      />
    </g>
  );
}
