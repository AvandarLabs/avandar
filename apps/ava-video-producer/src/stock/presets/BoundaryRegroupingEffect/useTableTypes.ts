import { useFittingType } from "../../primitives/RoomyLabel/useFittingType";
import { getGroupingFromCells } from "./getGroupingFromCells";
import { getTitleRoomFromLabel } from "./getTitleRoomFromLabel";
import { getZoneRooms } from "./getZoneRooms";
import type { Input } from "./BoundaryRegroupingEffect.schema";
import type { TableTypes } from "./GroupingTable";

/** One size for each kind of label, so that the tables can be compared. */
export function useTableTypes(input: Input): TableTypes {
  const rooms = [0, 1].flatMap((index) => {
    return getGroupingFromCells({ input, index }).map((zone) => {
      return getZoneRooms({ zone, input });
    });
  });
  const getRooms = (kind: keyof (typeof rooms)[number]) => {
    return rooms.map((zone) => {
      return zone[kind];
    });
  };
  return {
    title: useFittingType({
      step: "md",
      rooms: input.groupings.map(({ label }) => {
        return getTitleRoomFromLabel(label);
      }),
    }),
    label: useFittingType({ step: "xs", rooms: getRooms("label") }),
    fraction: useFittingType({ step: "3xs", rooms: getRooms("fraction") }),
    value: useFittingType({ step: "xl", rooms: getRooms("value") }),
  };
}
