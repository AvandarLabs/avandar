import { LabelInRoom } from "../../primitives/LabelInRoom/LabelInRoom";
import { useRoomyType } from "../../primitives/RoomyLabel/useRoomyType";
import { getIntensityTextFromIntensity } from "./getIntensityTextFromIntensity";
import { KernelChange } from "./KernelChange";
import { COLUMN } from "./kernelPlaces.constants";
import type { MarkedCell } from "./getMarkedCellFromInput";
import type { ReactNode } from "react";

type Props = {
  cell: MarkedCell;
  /** The value of the cell on this frame. */
  intensity: number;
  frame: number;
};

const PLACE = { x: COLUMN.x + 28, y: 353 } as const;
const ROOM = { width: 90, maxLines: 1, bottom: PLACE.y + 6 } as const;
const FIT = { slotId: "reading.initial", fieldPath: ["points"] };

/** The value of the marked cell under the first radius and under this one. */
export function CellValues({
  cell,
  intensity,
  frame,
}: Readonly<Props>): ReactNode {
  const [initial, now, final] = [cell.initial, intensity, cell.final].map(
    getIntensityTextFromIntensity,
  );
  const { fontSize } = useRoomyType({
    step: "xs",
    rooms: [initial, final].map((text) => {
      return { ...ROOM, y: PLACE.y, text };
    }),
  });
  return (
    <KernelChange
      {...{ ...PLACE, initial, fontSize, frame }}
      fits={{ initial: FIT, arrow: { ...FIT, slotId: "reading.arrow" } }}
    >
      {(x) => {
        return (
          <LabelInRoom
            {...{ ...ROOM, x, y: PLACE.y, fontSize }}
            text={now}
            fit={{ ...FIT, slotId: "reading.now" }}
          />
        );
      }}
    </KernelChange>
  );
}
