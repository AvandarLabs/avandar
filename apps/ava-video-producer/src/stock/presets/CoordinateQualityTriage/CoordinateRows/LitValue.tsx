import { PaintedFitText } from "../../../primitives/FitText/PaintedFitText/PaintedFitText";
import { getLastBaselineRise } from "../../../primitives/LabelInRoom/getLastBaselineRise";
import { useLabelInRoom } from "../../../primitives/LabelInRoom/useLabelInRoom";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ValueLight } from "./ValueLight";
import type {
  LabelRoom,
  RoomyType,
} from "../../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { TriagedRow } from "../makeCoordinateTriageFromInputAndFrame";
import type { ReactNode } from "react";

type Props = {
  row: TriagedRow;
  field: "latitude" | "longitude";
  x: number;
  frame: number;
  /** The color of the light, if this value decides about its row. */
  color: string;
  room: LabelRoom;
  type: RoomyType;
};

/** From the usual first baseline of a value up to the edge of its light. */
const ABOVE = 12.4;
const BESIDE = 6;
/** From the last baseline down to the edge, over what letters hang below. */
const BELOW = { free: 4, letters: 0.21 } as const;
/** The light ends above the next row. */
const TALLEST = 46.5;

/** One value as it was supplied, lit from the moment it decides. */
export function LitValue({
  row,
  field,
  x,
  frame,
  color,
  room,
  type: { fontSize, drop },
}: Readonly<Props>): ReactNode {
  const { corner } = GraphicThemeHooks.useGraphicTokens();
  const shapes = GraphicThemeHooks.useGraphicShapeScales();
  const path = ["rows", row.index, field];
  const fitted = useLabelInRoom({
    ...room,
    ...{ x, fontSize },
    y: room.y + drop,
    fit: { slotId: path.join("."), fieldPath: path },
  });
  const rise = fitted ? getLastBaselineRise(fitted) : 0;
  const below = drop + rise + BELOW.letters * fontSize + BELOW.free;
  return (
    <g>
      {row.isLit && row.decidedBy.includes(field) ? (
        <ValueLight
          {...{ row, field, frame, color }}
          box={{
            x: x - BESIDE,
            y: room.y - ABOVE,
            width: room.width + BESIDE,
            height: Math.min(ABOVE + below, TALLEST),
            rx: shapes.corner(corner.chip),
          }}
        />
      ) : undefined}
      <PaintedFitText fitted={fitted} />
    </g>
  );
}
