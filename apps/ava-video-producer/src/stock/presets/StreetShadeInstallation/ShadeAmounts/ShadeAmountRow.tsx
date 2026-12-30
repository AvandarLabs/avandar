import { LabelInRoom } from "../../../primitives/LabelInRoom/LabelInRoom";
import { SHADE_PLACES } from "../getShadeLayoutFromInput";
import type { LabelStackRoom } from "../../../primitives/useLabelStacks/getLabelStackRooms/getLabelStackRooms";
import type { ReactNode } from "react";

/** One amount, its place in the row and the sign in front of it. */
export type ShadeAmount = {
  part: "existing" | "added" | "shaded" | "unshaded";
  text: string;
  sign?: "=" | "+";
};

type Props = {
  amounts: readonly ShadeAmount[];
  room: LabelStackRoom;
  /** What the slots and fields of the amounts belong to. */
  slot: string;
  fieldPath: Array<string | number>;
};

const { x, step, width } = SHADE_PLACES.amounts;
const COLUMNS = ["existing", "added", "shaded", "unshaded"] as const;
/** The space between two amounts, where a sign has its place. */
const GAP = step - width;

/** Amounts next to each other, each one in the column of its head. */
export function ShadeAmountRow({
  amounts,
  room,
  slot,
  fieldPath,
}: Readonly<Props>): ReactNode {
  return amounts.map(({ part, text, sign }) => {
    const left = x + COLUMNS.indexOf(part) * step;
    return (
      <g key={part}>
        {sign ? (
          <LabelInRoom
            {...room}
            text={sign}
            x={left - GAP / 2}
            width={GAP}
            anchor="middle"
            fit={{ slotId: `${slot}.${part}Sign`, fieldPath }}
          />
        ) : undefined}
        <LabelInRoom
          {...room}
          text={text}
          x={left}
          fit={{ slotId: `${slot}.${part}`, fieldPath }}
        />
      </g>
    );
  });
}
