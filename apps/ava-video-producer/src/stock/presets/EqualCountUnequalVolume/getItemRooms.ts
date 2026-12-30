import { getByteLabelFromBytes } from "./getByteLabelFromBytes";
import { TABS } from "./volumePlaceHelpers";
import type { LabelRoom } from "../../primitives/RoomyLabel/roomyLabelHelpers";
import type { Input } from "./EqualCountUnequalVolume.schema";

/** The rooms for the name of an item and for its size. */
export type ItemRooms = { name: LabelRoom; size: LabelRoom };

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
