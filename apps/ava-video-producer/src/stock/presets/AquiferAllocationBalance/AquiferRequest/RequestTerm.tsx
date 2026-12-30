import { LowLabel } from "../../../primitives/LabelInRoom/LowLabel";
import { AquiferAmount } from "../AquiferAmount";
import { AquiferOwnershipKey } from "../AquiferOwnershipKey";
import type { AquiferType } from "../useAquiferType";
import type { ReactNode } from "react";

type Props = {
  owner: "requested" | "approved" | "unallocated";
  /** The number of the same part in the column or at the tank. */
  number?: number;
  label: string;
  amount: number;
  unit: string;
  fieldPath: string[];
  type: AquiferType;
  color?: string;
};

const COLUMN_X = { requested: 240, approved: 464, unallocated: 688 };
const WIDTH = 200;
/** The room a key takes in front of its amount. */
const KEY_WIDTH = 28;
const LABEL_Y = 475;
const LABEL_BOTTOM = 517;
const AMOUNT_Y = 542;

/** One part of the request: its name and its amount. */
export function RequestTerm({
  owner,
  number,
  label,
  amount,
  unit,
  fieldPath,
  type,
  color,
}: Readonly<Props>): ReactNode {
  const x = COLUMN_X[owner];
  const inset = number === undefined ? 0 : KEY_WIDTH;
  const slot = `request.${owner}`;
  return (
    <g data-request-term={owner}>
      <LowLabel
        {...{ x, color }}
        type={type.label}
        text={label}
        y={LABEL_Y}
        bottom={LABEL_BOTTOM}
        width={WIDTH}
        fit={{ slotId: `${slot}.label`, fieldPath: ["copy", owner] }}
      />
      {number === undefined ? undefined : (
        <AquiferOwnershipKey
          {...{ number }}
          x={x + 10}
          y={AMOUNT_Y - 4}
          slotId={`${slot}.key`}
          fieldPath={["copy", owner]}
        />
      )}
      <AquiferAmount
        {...{ fieldPath, unit, color }}
        owner={slot}
        amount={String(amount)}
        x={x + inset}
        y={AMOUNT_Y}
        width={WIDTH - inset}
        type={type.amount}
      />
    </g>
  );
}
