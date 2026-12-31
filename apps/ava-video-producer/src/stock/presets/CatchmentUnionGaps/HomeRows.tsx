import { prop } from "@avandar/utils";
import { RoomyLabel } from "../../primitives/RoomyLabel/RoomyLabel";
import { useRoomyType } from "../../primitives/RoomyLabel/useRoomyType";
import { HOME_ROWS } from "./catchmentPlaces.constants";
import { HomeBadge } from "./HomeBadge";
import type { LabelRoom } from "../../primitives/RoomyLabel/roomyLabelHelpers";
import type { Home } from "./getHomesFromInput";
import type { ReactNode } from "react";

type Row = { y: number; room: LabelRoom };
type Props = {
  homes: readonly Home[];
  frame: number;
  accent: string;
  isHatched: boolean;
};

function _getRow({ label }: Home, index: number): Row {
  const y = HOME_ROWS.y + index * HOME_ROWS.pitch;
  const room = { text: label, width: 282, maxLines: 1 };
  return { y, room: { ...room, y: y + 4, bottom: y + 13 } };
}

/** The homes by number and name, with the same marks as on the map. */
export function HomeRows({
  homes,
  frame,
  accent,
  isHatched,
}: Readonly<Props>): ReactNode {
  const rows = homes.map(_getRow);
  const type = useRoomyType({
    step: "3xs",
    rooms: rows.map(prop("room")),
  });
  return (
    <g>
      {homes.map((home, index) => {
        const { y, room } = rows[index];
        const isCovered = home.areaIndexes.length > 0;
        return (
          <g
            key={home.id}
            data-household={home.id}
            data-covered-home={isCovered}
          >
            <HomeBadge
              {...{ home, index, y, frame, accent, isHatched }}
              x={HOME_ROWS.x}
              place="list"
            />
            <RoomyLabel
              {...room}
              x={HOME_ROWS.namesX}
              type={type}
              fit={{
                slotId: `households.${index}.label`,
                fieldPath: ["households", index, "label"],
              }}
            />
          </g>
        );
      })}
    </g>
  );
}
