import { RoomyLabel } from "../../primitives/RoomyLabel/RoomyLabel";
import { PlotBadge } from "./PlotBadge";
import { RestCell } from "./RestCell";
import { TABLE } from "./setbackPlaces.constants";
import { useRowRooms } from "./useRowRooms";
import type { Plot } from "./getPlotsFromInput";
import type { ReactNode } from "react";

type Props = {
  plot: Plot;
  index: number;
  accent: string;
  /** What the row says if nothing is left. */
  emptyWords: string;
  hasSizes: boolean;
  /** Whether it says what is left by now. */
  isAnswered: boolean;
};

/** A plot by number and name, with its own size and what is left of it. */
export function PlotRow({
  plot,
  index,
  accent,
  emptyWords,
  hasSizes,
  isAnswered,
}: Readonly<Props>): ReactNode {
  const y = TABLE.y + index * TABLE.pitch;
  const path = ["parcels", index];
  const rooms = useRowRooms({ plot, y, emptyWords, hasSizes });
  return (
    <g data-plot-row={plot.id}>
      <PlotBadge
        {...{ index, accent }}
        id={plot.id}
        x={TABLE.numbersX}
        y={y - 4}
        place="table"
      />
      <RoomyLabel
        {...rooms.name}
        x={TABLE.plotX}
        type={rooms.types.row}
        fit={{
          slotId: `${path.join(".")}.label`,
          fieldPath: [...path, "label"],
        }}
      />
      {hasSizes ? (
        <RoomyLabel
          {...rooms.size}
          x={TABLE.plotX}
          type={rooms.types.row}
          fit={{ slotId: `${path.join(".")}.dimensions`, fieldPath: path }}
        />
      ) : undefined}
      {isAnswered ? (
        <RestCell {...{ plot, index, rooms, hasSizes }} />
      ) : undefined}
    </g>
  );
}
