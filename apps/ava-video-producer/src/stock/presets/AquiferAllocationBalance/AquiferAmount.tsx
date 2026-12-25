import { getPaintedWidthFromLayout } from "../../primitives/LabelInRoom/getPaintedWidthFromLayout";
import { LabelInRoom } from "../../primitives/LabelInRoom/LabelInRoom";
import { getRoomyLabelLayout } from "../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { RoomyType } from "../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { ReactNode } from "react";

type Props = {
  /** Names the amount among all others, for example `initial`. */
  owner: string;
  /** The field the number comes from. */
  fieldPath: string[];
  amount: string;
  unit: string;
  x: number;
  y: number;
  width: number;
  type: RoomyType;
  color?: string;
};

/** A number and its unit, and the line both have to share. */
type UnitRoom = {
  amount: string;
  unit: string;
  width: number;
  fontSize: RoomyType["fontSize"];
  role: Parameters<typeof getRoomyLabelLayout>[0]["role"];
};

/** The room under a line of letters, and from one line to the next. */
const DEPTH = 0.3;
const LINE_STEP = 1.35;
/** From the number to its unit, in type sizes. */
const GAP = 0.4;

/**
 * Where the unit stands after its number, or undefined when it has no room
 * there. A theme may set letters apart, which both widths include.
 */
function _getUnitOffset({
  amount,
  unit,
  ...room
}: Readonly<UnitRoom>): number | undefined {
  const line = { ...room, maxLines: 1 };
  const number = getRoomyLabelLayout({ ...line, text: amount });
  if (!number) {
    return undefined;
  }
  const offset = getPaintedWidthFromLayout(number) + GAP * room.fontSize;
  const width = room.width - offset;
  const hasRoom =
    width > 0 &&
    getRoomyLabelLayout({ ...line, width, text: unit }) !== undefined;
  return hasRoom ? offset : undefined;
}

/**
 * A number with its unit. The unit stands right after the number, or under it
 * where both have no room on one line.
 */
export function AquiferAmount({
  owner,
  fieldPath,
  amount,
  unit,
  x,
  y,
  width,
  type,
  color,
}: Readonly<Props>): ReactNode {
  const { fontSize, drop } = type;
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const offset = _getUnitOffset({ amount, unit, width, fontSize, role });
  const unitX = offset ?? 0;
  const lineStep = offset === undefined ? LINE_STEP * fontSize : 0;
  const line = { fontSize, color, maxLines: 1 };
  const [first, second] = [y + drop, y + drop + lineStep];
  // The unit of the storage at the start stands for the field as such.
  const unitSlot = owner === "initial" ? "copy.unit" : `amounts.${owner}.unit`;
  return (
    <>
      <LabelInRoom
        {...{ ...line, x, width }}
        text={amount}
        y={first}
        bottom={first + DEPTH * fontSize}
        fit={{ slotId: `amounts.${owner}`, fieldPath }}
      />
      <LabelInRoom
        {...line}
        text={unit}
        x={x + unitX}
        width={width - unitX}
        y={second}
        bottom={second + DEPTH * fontSize}
        fit={{ slotId: unitSlot, fieldPath: ["copy", "unit"] }}
      />
    </>
  );
}
