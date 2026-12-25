import { getLastBaselineRise } from "../../primitives/LabelInRoom/getLastBaselineRise";
import { getPaintedWidthFromLayout } from "../../primitives/LabelInRoom/getPaintedWidthFromLayout";
import { LabelInRoom } from "../../primitives/LabelInRoom/LabelInRoom";
import { getRoomyLabelLayout } from "../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { RoomyType } from "../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { ReactNode } from "react";

type Props = {
  /** Names the amount among all others, for example `patches.0`. */
  owner: string;
  /** The field the number comes from. */
  fieldPath: string[];
  amount: string;
  unit: string;
  /** The field of the unit. */
  unitField: "areaUnit" | "lengthUnit";
  x: number;
  y: number;
  width: number;
  type: RoomyType;
};

/** The room under a line of letters, and from one line to the next. */
const DEPTH = 0.3;
const LINE_STEP = 1.35;
/** From the number to its unit, in type sizes. */
const GAP = 0.4;

/** An amount with many digits may take this many lines. */
const MOST_LINES = 3;

/** A number and its unit, and the column both have to share. */
type UnitRoom = {
  amount: string;
  unit: string;
  width: number;
  fontSize: RoomyType["fontSize"];
  role: Parameters<typeof getRoomyLabelLayout>[0]["role"];
};

/**
 * Where the unit stands from the first letter of its number: after it, or
 * under it where there is no room. A theme may set letters apart, which the
 * widths include.
 */
function _getUnitPlace({ amount, unit, ...room }: Readonly<UnitRoom>): {
  x: number;
  y: number;
} {
  const number = getRoomyLabelLayout({ ...room, text: amount });
  const rise = number ? getLastBaselineRise(number) : 0;
  const under = { x: 0, y: rise + LINE_STEP * room.fontSize };
  if (!number || rise > 0) {
    return under;
  }
  const x = getPaintedWidthFromLayout(number) + GAP * room.fontSize;
  const width = room.width - x;
  const line = { ...room, width, text: unit, maxLines: 1 };
  return width > 0 && getRoomyLabelLayout(line) ? { x, y: 0 } : under;
}

/**
 * A number with its unit. The unit stands right after the number, or under it
 * where both have no room on one line.
 */
export function LandAmount({
  owner,
  fieldPath,
  amount,
  unit,
  unitField,
  x,
  y,
  width,
  type: { fontSize, drop },
}: Readonly<Props>): ReactNode {
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const place = _getUnitPlace({ amount, unit, width, fontSize, role });
  const first = y + drop;
  const second = first + place.y;
  return (
    <>
      <LabelInRoom
        {...{ x, width, fontSize }}
        text={amount}
        y={first}
        bottom={place.y > 0 ? second - fontSize : first + DEPTH * fontSize}
        maxLines={MOST_LINES}
        fit={{ slotId: `amounts.${owner}`, fieldPath }}
      />
      <LabelInRoom
        {...{ fontSize }}
        text={unit}
        x={x + place.x}
        width={width - place.x}
        y={second}
        bottom={second + DEPTH * fontSize}
        maxLines={1}
        fit={{
          slotId: `amounts.${owner}.unit`,
          fieldPath: ["copy", unitField],
        }}
      />
    </>
  );
}
