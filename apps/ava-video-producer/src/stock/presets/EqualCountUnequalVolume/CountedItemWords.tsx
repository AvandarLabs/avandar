import { PlacedLabel } from "../../primitives/RoomyLabel/PlacedLabel";
import { getItemRooms } from "./getItemRooms";
import { VOLUME_CUES } from "./getPieceSpan";
import { type CountedItemTypes } from "./useCountedItemTypes";
import { TABS, WORDS } from "./volumePlaceHelpers";
import type { Input } from "./EqualCountUnequalVolume.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  frame: number;
  groupIndex: number;
  index: number;
  /** The top of the tab. */
  y: number;
  types: CountedItemTypes;
};

/** From an edge of a tab to its words. */
const INSET = 10;

/** The name of an item and, once it is measured, its size. */
export function CountedItemWords({
  input: { groups, measure, showItemSizes },
  frame,
  groupIndex,
  index,
  y,
  types,
}: Readonly<Props>): ReactNode {
  const item = groups[groupIndex].items[index];
  const { displayUnit } = measure;
  const rooms = getItemRooms({ item, displayUnit, y });
  const path = ["groups", groupIndex, "items", index];
  const common = { middle: y + TABS.height / 2, card: "surface" } as const;
  return (
    <g>
      <PlacedLabel
        {...{ ...rooms.name, ...common, type: types.name }}
        x={WORDS.x + INSET}
        fit={{
          slotId: `${path.join(".")}.label`,
          fieldPath: [...path, "label"],
        }}
      />
      {showItemSizes && frame >= VOLUME_CUES.sizes ? (
        <PlacedLabel
          {...{ ...rooms.size, ...common, type: types.size }}
          x={WORDS.x + WORDS.width - INSET}
          anchor="end"
          fit={{
            slotId: `${path.join(".")}.bytes`,
            fieldPath: [...path, "bytes"],
          }}
        />
      ) : null}
    </g>
  );
}
