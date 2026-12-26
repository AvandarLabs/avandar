import { RoomyLabel } from "../../../primitives/RoomyLabel/RoomyLabel";
import { LABEL_ROOMS } from "../labelRooms.constants";
import { LIST } from "../registrationPlaces.constants";
import { getPairText } from "./getPairText";
import type { RoomyType } from "../../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { Landmark } from "../getLandmarksFromInput";
import type { ReactNode } from "react";

type Props = {
  landmark: Landmark;
  /** The left edge of the landmark's column. */
  left: number;
  type: RoomyType;
  isFound: boolean;
};

/** The coordinates of a landmark, those of the second grid once it is found. */
export function ListPairs({
  landmark: { id, index, at },
  left,
  type,
  isFound,
}: Readonly<Props>): ReactNode {
  const grids = isFound ? (["source", "target"] as const) : ["source" as const];
  return (
    <>
      {grids.map((grid) => {
        return (
          <g key={grid} data-coordinate-pair={id} data-pair={grid}>
            <RoomyLabel
              {...LABEL_ROOMS[`${grid}Pair`]}
              x={left + LIST.pair}
              text={getPairText(at[grid])}
              type={type}
              fit={{
                slotId: `landmarks.${index}.${grid}Pair`,
                fieldPath: ["landmarks", index],
              }}
            />
          </g>
        );
      })}
    </>
  );
}
