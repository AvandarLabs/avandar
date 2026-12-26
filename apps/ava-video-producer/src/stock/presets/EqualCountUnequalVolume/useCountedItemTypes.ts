import { useFittingType } from "../../primitives/RoomyLabel/useFittingType";
import { getByteLabelFromBytes } from "./getByteLabelFromBytes";
import { TABS } from "./volumePlaceHelpers";
import type {
  LabelRoom,
  RoomyType,
} from "../../primitives/RoomyLabel/roomyLabelHelpers";
import type { Input } from "./EqualCountUnequalVolume.schema";

/** The sizes of all names and of all sizes on the tabs. */
export type CountedItemTypes = { name: RoomyType; size: RoomyType };

type ItemRooms = { name: LabelRoom; size: LabelRoom };

/** The room for both labels of an item, on a tab with this top. */
export function getItemRooms({
  item,
  displayUnit,
  y,
}: Readonly<{
  item: Input["groups"][number]["items"][number];
  displayUnit: Input["measure"]["displayUnit"];
  y: number;
}>): ItemRooms {
  const room = { y: y + 13, bottom: y + TABS.height - 1 };
  const size = getByteLabelFromBytes({ bytes: item.bytes, displayUnit });
  return {
    name: { ...room, text: item.label, width: 215, maxLines: 2 },
    size: { ...room, text: size, width: 120, maxLines: 1 },
  };
}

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
