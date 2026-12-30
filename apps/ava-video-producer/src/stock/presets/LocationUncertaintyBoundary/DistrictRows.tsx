import { useRoomyType } from "../../primitives/RoomyLabel/useRoomyType";
import { DistrictRow } from "./DistrictRow";
import { getDistrictRoom } from "./getDistrictRoom";
import { useDistrictColors } from "./useDistrictColors";
import type { Input } from "./LocationUncertaintyBoundary.schema";
import type { ReactNode } from "react";

type Props = {
  districts: Input["districts"];
  /** The districts that the explained circle reaches, by their place. */
  possible: readonly number[];
  frame: number;
  accent: string;
};

/** The districts by name, each with a cell for whether it is possible. */
export function DistrictRows({
  districts,
  possible,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const colors = useDistrictColors(accent);
  const type = useRoomyType({
    step: "xs",
    rooms: districts.map(({ label }, index) => {
      return getDistrictRoom({ label, index });
    }),
  });
  return (
    <g>
      {districts.map((district, index) => {
        return (
          <DistrictRow
            key={district.id}
            {...{ district, index, frame, type }}
            color={colors[index]}
            // The schema bounds districts to four. Creating a Set for
            // this frame costs more than these bounded array lookups.
            // react-doctor-disable-next-line js-set-map-lookups
            isPossible={possible.includes(index)}
          />
        );
      })}
    </g>
  );
}
