import { RoomyLabel } from "../../../primitives/RoomyLabel/RoomyLabel";
import { usePaintedWidth } from "../../../primitives/RoomyLabel/usePaintedWidth";
import { useRoomyType } from "../../../primitives/RoomyLabel/useRoomyType";
import type { ReactNode } from "react";

type Props = { tolerance: number; unit: string };

const PLACE = { x: 480, y: 346, bottom: 386, width: 440 } as const;
/** Between the figure and its unit. */
const GAP = 10;

/** The largest distance that a point may have to the line without it. */
export function LedgerTolerance({
  tolerance,
  unit,
}: Readonly<Props>): ReactNode {
  const { x, y, bottom, width } = PLACE;
  const figure = { text: `≤ ${tolerance}`, width: 260, maxLines: 2, y, bottom };
  const type = useRoomyType({ step: "md", rooms: [figure] });
  const figureWidth = usePaintedWidth({ rooms: [figure], type });
  const words = {
    text: unit,
    width: width - figureWidth - GAP,
    maxLines: 3,
    y,
    bottom,
  };
  const wordType = useRoomyType({ step: "xs", rooms: [words] });
  return (
    <g>
      <RoomyLabel
        {...{ ...figure, x, type }}
        fit={{ slotId: "tolerance", fieldPath: ["tolerance"] }}
      />
      <RoomyLabel
        {...words}
        x={x + figureWidth + GAP}
        type={wordType}
        fit={{ slotId: "labels.unit", fieldPath: ["labels", "unit"] }}
      />
    </g>
  );
}
