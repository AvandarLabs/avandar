import { RoomyLabel } from "../../primitives/RoomyLabel/RoomyLabel";
import { useRoomyType } from "../../primitives/RoomyLabel/useRoomyType";
import { TABLE } from "./setbackPlaces.constants";
import type { Input } from "./ParcelSetbackInset.schema";
import type { ReactNode } from "react";

type Props = { copy: Input["copy"] };

const COLUMNS = [
  { field: "parcel", x: TABLE.plotX },
  { field: "envelope", x: TABLE.restX },
] as const;

/** What the two columns of sizes say about each plot. */
export function TableHeads({ copy }: Readonly<Props>): ReactNode {
  const rooms = COLUMNS.map(({ field }) => {
    return {
      text: copy[field],
      width: TABLE.columnWidth,
      maxLines: 4,
      y: TABLE.headsY,
      bottom: TABLE.headsY + 52,
    };
  });
  const type = useRoomyType({ step: "3xs", rooms });
  return (
    <g>
      {COLUMNS.map(({ field, x }, index) => {
        return (
          <RoomyLabel
            key={field}
            {...rooms[index]}
            {...{ x, type }}
            fit={{ slotId: `copy.${field}`, fieldPath: ["copy", field] }}
          />
        );
      })}
    </g>
  );
}
