import { LabelInRoom } from "../../../primitives/LabelInRoom/LabelInRoom";
import { LowLabel } from "../../../primitives/LabelInRoom/LowLabel";
import { useQuietInk } from "../../../primitives/useQuietInk";
import { BALANCE_COLUMNS } from "./balanceColumns.constants";
import type { RoomyType } from "../../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { ReactNode } from "react";

type Props = {
  owner: "before" | "after";
  /** The areas that make up the habitat. */
  parts: readonly number[];
  habitat: number;
  other: number;
  /** The whole region, which stays as large as it is. */
  total: number;
  type: RoomyType;
  unit: string;
};

/** The areas stand over the first band and under the second one. */
const OVER = { y: 474, bottom: 489 };
const UNDER = { y: 544, bottom: 576 };
const MOST_LINES = 3;
/** Digits after these ones say nothing about an area of land. */
const NUM_DIGITS = 12;

function _getText(area: number): string {
  return String(Number(area.toPrecision(NUM_DIGITS)));
}

/** The areas of one band: the habitat with its parts, the rest, the whole. */
export function BalanceAreas({
  owner,
  parts,
  habitat,
  other,
  total,
  type,
  unit,
}: Readonly<Props>): ReactNode {
  const quietInk = useQuietInk();
  const sum = `${parts.map(_getText).join(" + ")} = ${_getText(habitat)}`;
  const texts = {
    habitat: { text: sum, ink: undefined, path: ["patches"] },
    other: { text: _getText(other), ink: quietInk, path: ["landBoundaryHa"] },
    total: {
      text: `= ${_getText(total)}`,
      ink: undefined,
      path: ["landBoundaryHa"],
    },
  };
  return (["habitat", "other", "total"] as const).map((column) => {
    const { text, ink, path } = texts[column];
    const label = {
      ...BALANCE_COLUMNS[column],
      text: `${text} ${unit}`,
      color: ink,
      fit: { slotId: `balance.${owner}.${column}`, fieldPath: path },
    };
    return owner === "before" ? (
      <LowLabel key={column} {...{ ...label, ...OVER, type }} />
    ) : (
      <LabelInRoom
        key={column}
        {...{ ...label, ...UNDER }}
        fontSize={type.fontSize}
        y={UNDER.y + type.drop}
        maxLines={MOST_LINES}
      />
    );
  });
}
