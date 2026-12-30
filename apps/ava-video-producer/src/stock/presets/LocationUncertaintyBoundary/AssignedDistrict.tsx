import { RoomyLabel } from "../../primitives/RoomyLabel/RoomyLabel";
import { useRoomyType } from "../../primitives/RoomyLabel/useRoomyType";
import { SteadyRect } from "../../primitives/SteadyShape/SteadyRect";
import { DistrictSwatch } from "./DistrictSwatch";
import { ANSWER_CELL } from "./getMapPointFromPosition";
import { useDistrictColors } from "./useDistrictColors";
import { useMapInk } from "./useMapInk";
import type { ReactNode } from "react";

type Props = {
  id: string;
  index: number;
  y: number;
  /** The district's place in the list, or -1 while it stays open. */
  district: number;
  accent: string;
};

/** The one district a record surely lies in, or a question mark. */
export function AssignedDistrict({
  id,
  index,
  y,
  district,
  accent,
}: Readonly<Props>): ReactNode {
  const colors = useDistrictColors(accent);
  const ink = useMapInk();
  const room = { text: "?", width: 20, maxLines: 1, y: y + 16, bottom: y + 20 };
  const type = useRoomyType({ step: "3xs", rooms: [room] });
  const fit = {
    slotId: `locations.${index}.district`,
    fieldPath: ["locations", index],
  };
  const { x } = ANSWER_CELL;
  return (
    <g data-accounting-bracket={id}>
      {district < 0 ? (
        <g>
          <SteadyRect {...ANSWER_CELL} y={y} fill="none" stroke={ink} />
          <RoomyLabel {...room} {...{ type, fit }} x={x + 14} card="surface" />
        </g>
      ) : (
        <DistrictSwatch {...{ district, x, y, fit }} color={colors[district]} />
      )}
    </g>
  );
}
