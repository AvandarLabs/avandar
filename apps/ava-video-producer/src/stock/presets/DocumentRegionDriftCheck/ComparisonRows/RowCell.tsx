import { RoomyLabel } from "../../../primitives/RoomyLabel/RoomyLabel";
import { useRoomyType } from "../../../primitives/RoomyLabel/useRoomyType";
import {
  CELL_PADDING,
  getCellBox,
  NAME_ROOM,
  ROW_NAMES,
} from "./comparisonRows.constants";
import { RowValue } from "./RowValue";
import type { FitTextSize } from "../../../primitives/FitText/wrapTextToLines";
import type { Input } from "../DocumentRegionDriftCheck.schema";
import type { RowName, Side } from "../driftLayout.constants";
import type { ReactNode } from "react";

type Props = { input: Input; row: RowName; side: Side; valueSize: FitTextSize };

/** What a cell says: what is compared, and what it is on this side. */
export function RowCell({
  input,
  row,
  side,
  valueSize,
}: Readonly<Props>): ReactNode {
  const cell = getCellBox({ row, side });
  const type = useRoomyType({
    step: "3xs",
    rooms: Object.values(ROW_NAMES).map((text) => {
      return { ...NAME_ROOM, text };
    }),
  });
  return (
    <>
      <RoomyLabel
        {...{ ...NAME_ROOM, type }}
        text={ROW_NAMES[row]}
        x={cell.x + CELL_PADDING}
        y={cell.y + NAME_ROOM.y}
        bottom={cell.y + NAME_ROOM.bottom}
        card="surface"
        fit={{ slotId: `${side}.${row}.name`, fieldPath: [side, row] }}
      />
      <RowValue {...{ input, row, side }} fontSize={valueSize} />
    </>
  );
}
