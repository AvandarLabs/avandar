import { LabelInRoom } from "../../../primitives/LabelInRoom/LabelInRoom";
import { CARBON_PLACES } from "../carbonPlaces.constants";
import type { Input } from "../CarbonStorageAccounting.schema";
import type { LabelStackRoom } from "../useLabelStacks/getLabelStackRooms";
import type { ReactNode } from "react";

type Field = "retained" | "operations" | "net";
type Props = {
  /** The rooms of the amount, the unit and the name. */
  rooms: LabelStackRoom[];
  copy: Input["copy"];
  field: Field;
  amount: number;
};

const { account, net } = CARBON_PLACES;
/** The column of each term, and the sign in front of it. */
const TERMS: Record<Field, { column: number; sign?: string }> = {
  retained: { column: 0 },
  operations: { column: 1, sign: "−" },
  net: { column: 2, sign: "=" },
};
const GAP = net.step - net.column;

/** One term of the subtraction: its sign, amount, unit and name. */
export function CarbonNetTerm({
  rooms,
  copy,
  field,
  amount,
}: Readonly<Props>): ReactNode {
  const { column, sign } = TERMS[field];
  const x = account.x + column * net.step;
  const labels = [
    { part: "amount", text: String(amount), fieldPath: ["capture"] },
    {
      part: "unit",
      text: copy.accountingUnit,
      fieldPath: ["copy", "accountingUnit"],
    },
    { part: "name", text: copy[field], fieldPath: ["copy", field] },
  ];
  return (
    <>
      {sign ? (
        <LabelInRoom
          {...rooms[0]}
          text={sign}
          x={x - GAP / 2}
          width={GAP - 4}
          anchor="middle"
          fit={{ slotId: `net.${field}.sign`, fieldPath: ["capture"] }}
        />
      ) : undefined}
      {labels.map(({ part, text, fieldPath }, row) => {
        const fit = { slotId: `net.${field}.${part}`, fieldPath };
        return <LabelInRoom key={part} {...{ ...rooms[row], text, x, fit }} />;
      })}
    </>
  );
}
