import { LabelInRoom } from "../../../primitives/LabelInRoom/LabelInRoom";
import { LABEL_ROOMS } from "../labelRooms.constants";
import {
  DIGIT_MIDDLE,
  GRID,
  type GridName,
} from "../registrationPlaces.constants";
import type { RoomyType } from "../../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { ReactNode } from "react";

type Props = { grid: GridName; type: RoomyType };

/** From a grid to its own numbers, past a mark on its edge. */
const BESIDE = 16;

/**
 * Where the numbers of a grid begin and end. They run to the right and, as on
 * a map sheet, down: nought is above and a hundred below.
 */
export function EndMarks({
  grid,
  type: { fontSize },
}: Readonly<Props>): ReactNode {
  const { width, maxLines } = LABEL_ROOMS.number;
  const left = GRID.left[grid];
  return (
    <g>
      {[0, GRID.most].flatMap((value) => {
        const away = value * GRID.unit;
        return [
          {
            axis: "x",
            x: left + away,
            y: GRID.top - BESIDE,
            anchor: "middle",
          } as const,
          {
            axis: "y",
            x: left - BESIDE,
            y: GRID.top + away + DIGIT_MIDDLE * fontSize,
            anchor: "end",
          } as const,
        ].map(({ axis, ...place }) => {
          return (
            <g key={`${axis}${value}`} data-end-mark={`${grid}:${axis}`}>
              <LabelInRoom
                {...{ fontSize, width, maxLines, ...place }}
                text={String(value)}
                bottom={place.y + fontSize}
                fit={{
                  slotId: `axes.${grid}.${axis}.${value}`,
                  fieldPath: ["frames", grid],
                }}
              />
            </g>
          );
        });
      })}
    </g>
  );
}
