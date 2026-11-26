import { ClinicCheckedLabel } from "../ClinicCheckedLabel";
import type { Input } from "../MobileClinicRelocation.schema";
import type { ReactNode } from "react";

type LedgerRow =
  | {
      key: "people";
      label: Input["copy"]["people"];
      value: number;
      visible: boolean;
    }
  | {
      key: "booked";
      label: Input["copy"]["booked"];
      value: number;
      visible: boolean;
    }
  | {
      key: "unbooked";
      label: Input["copy"]["unbooked"];
      value: number;
      visible: boolean;
    }
  | {
      key: "slots";
      label: Input["copy"]["slots"];
      value: string;
      visible: Input["showSlotLedger"];
    }
  | {
      key: "open";
      label: Input["copy"]["open"];
      value: number;
      visible: Input["showSlotLedger"];
    };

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
              fontSize={18}
              maxLines={1}
              breakLongWords={false}
            />
            <ClinicCheckedLabel
              slotId={`copy.${row.key}`}
              text={row.label}
              x={50 + index * 180}
              y={516}
              width={165}
              fontSize={12}
              maxLines={6}
            />
          </g>
        ) : undefined;
      })}
    </>
  );
}
