import { useFittingType } from "../../primitives/RoomyLabel/useFittingType";
import { getItemRooms, type ItemRooms } from "./getItemRooms";
import type {
  LabelRoom,
  RoomyType,
} from "../../primitives/RoomyLabel/roomyLabelHelpers";
import type { Input } from "./EqualCountUnequalVolume.schema";

/** The sizes of all names and of all sizes on the tabs. */
export type CountedItemTypes = { name: RoomyType; size: RoomyType };

/** One size for the names and one for the sizes, on every tab. */
export function useCountedItemTypes({
  groups,
  measure: { displayUnit },
}: Readonly<Input>): CountedItemTypes {
  const rooms = groups.flatMap(({ items }) => {
    return items.map((item) => {
      return getItemRooms({ item, displayUnit, y: 0 });
    });
  });
  return {
    name: useFittingType({
      step: "3xs",
      rooms: rooms.map(({ name }) => {
        return name;
      }),
    }),
    size: useFittingType({
      step: "3xs",
      rooms: rooms.map(({ size }) => {
        return size;
      }),
    }),
  };
}
