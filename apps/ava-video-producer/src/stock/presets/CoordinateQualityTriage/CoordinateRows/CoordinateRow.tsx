import { RoomyLabel } from "../../../primitives/RoomyLabel/RoomyLabel";
import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ROWS } from "../triagePlaces.constants";
import { RowKey } from "./RowKey";
import { RowValues } from "./RowValues";
import type { RoomyType } from "../../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { TriagedRow } from "../makeCoordinateTriageFromInputAndFrame";
import type { RowRooms } from "./getRowRooms";
import type { ReactNode } from "react";

type Props = {
  row: TriagedRow;
  rooms: RowRooms;
  types: { name: RoomyType; values: RoomyType };
  frame: number;
  accent: string;
  hasValues: boolean;
};

/** From the middle of a key up to the line over its row. */
const LINE_ABOVE = 10.5;
/** The heaviest line that leaves the words over and under it free. */
const HEAVIEST = 1.5;

/** A supplied row with its key, its name and, if shown, its two values. */
export function CoordinateRow({
  row,
  rooms,
  types,
  frame,
  accent,
  hasValues,
}: Readonly<Props>): ReactNode {
  const { color, sketch } = GraphicThemeHooks.useGraphicTokens();
  const y = ROWS.y + row.index * ROWS.pitch;
  const lineY = y - LINE_ABOVE;
  return (
    <g data-reason={row.outcome}>
      <SteadyShape
        shape={{
          kind: "path",
          d: `M${ROWS.lineX} ${lineY} H${ROWS.right}`,
        }}
        profile={sketch.shape}
        stroke={color.line}
        strokeWidth={Math.min(useCappedStroke("hairline"), HEAVIEST)}
      />
      <RowKey {...{ row, accent, y }} />
      <RoomyLabel
        {...rooms.name}
        x={ROWS.idX}
        type={types.name}
        fit={{
          slotId: `rows.${row.index}.id`,
          fieldPath: ["rows", row.index, "id"],
        }}
      />
      {hasValues ? (
        <RowValues {...{ row, rooms, frame, accent }} type={types.values} />
      ) : undefined}
    </g>
  );
}
