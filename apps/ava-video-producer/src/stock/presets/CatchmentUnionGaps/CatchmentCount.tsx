import { RoomyLabel } from "../../primitives/RoomyLabel/RoomyLabel";
import { usePaintedWidth } from "../../primitives/RoomyLabel/usePaintedWidth";
import type {
  LabelRoom,
  RoomyType,
} from "../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { Input } from "./CatchmentUnionGaps.schema";
import type { ReactNode } from "react";

type Props = {
  field: string;
  measure: Input["measure"];
  x: number;
  /** The right edge of the room for both. */
  right: number;
  figure: LabelRoom;
  unit: LabelRoom;
  types: { figure: RoomyType; unit: RoomyType };
};

/** Between a figure and its unit. */
const GAP = 8;

/** A count and right after it the unit it is counted in. */
export function CatchmentCount({
  field,
  measure,
  x,
  right,
  figure,
  unit,
  types,
}: Readonly<Props>): ReactNode {
  const width = usePaintedWidth({ rooms: [figure], type: types.figure });
  const unitX = x + width + GAP;
  return (
    <g data-total={field}>
      <RoomyLabel
        {...figure}
        x={x}
        type={types.figure}
        fit={{ slotId: `summary.${field}`, fieldPath: ["households"] }}
      />
      <RoomyLabel
        {...unit}
        x={unitX}
        width={right - unitX}
        type={types.unit}
        fit={{
          slotId: `copy.${measure}.${field}`,
          fieldPath: ["copy", measure],
        }}
      />
    </g>
  );
}
