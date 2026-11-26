import { ClinicCheckedLabel } from "../ClinicCheckedLabel";
import type { Input } from "../MobileClinicRelocation.schema";
import type { ReactNode } from "react";

type LedgerRowEntry<
  Key extends string,
  Label extends string,
  Value extends number | string,
  Visible extends boolean,
> = {
  key: Key;
  label: Label;
  value: Value;
  visible: Visible;
};

type LedgerRow =
  | LedgerRowEntry<"people", Input["copy"]["people"], number, boolean>
  | LedgerRowEntry<"booked", Input["copy"]["booked"], number, boolean>
  | LedgerRowEntry<"unbooked", Input["copy"]["unbooked"], number, boolean>
  | LedgerRowEntry<
      "slots",
      Input["copy"]["slots"],
      string,
      Input["showSlotLedger"]
    >
  | LedgerRowEntry<
      "open",
      Input["copy"]["open"],
      number,
      Input["showSlotLedger"]
    >;

type Props = {
  rows: readonly LedgerRow[];
};

/** Renders the string label with authored geometry. */
export function ClinicLedgerValues({ rows }: Readonly<Props>): ReactNode {
  return (
    <>
      {rows.map((row, index) => {
        return row.visible ? (
          <g key={row.key}>
            <ClinicCheckedLabel
              slotId={`ledger.${row.key}.value`}
              text={String(row.value)}
              x={50 + index * 180}
              y={495}
              width={165}
              size={18}
              maxLines={1}
              breakLongWords={false}
            />
            <ClinicCheckedLabel
              slotId={`copy.${row.key}`}
              text={row.label}
              x={50 + index * 180}
              y={516}
              width={165}
              size={12}
              maxLines={6}
            />
          </g>
        ) : undefined;
      })}
    </>
  );
}
