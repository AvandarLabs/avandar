import { PlacedLabel } from "../../primitives/RoomyLabel/PlacedLabel";
import { CategoryBar } from "./CategoryBar";
import { TALLIES, TOOL_COLUMN } from "./installPlaces";
import type { RoomyType } from "../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { TallyRooms } from "./getTallyRooms";
import type { ReactNode } from "react";

type Props = {
  categoryId: string;
  /** The rows counted in this category so far. */
  ids: readonly string[];
  index: number;
  rooms: TallyRooms;
  types: { name: RoomyType; count: RoomyType };
  accent: string;
};

/** A category, a segment for each row counted in it, and their number. */
export function CategoryTally({
  categoryId,
  ids,
  index,
  rooms,
  types,
  accent,
}: Readonly<Props>): ReactNode {
  const middle = TALLIES.y + index * TALLIES.pitch + TALLIES.height / 2;
  return (
    <g data-tally-category={categoryId} data-category-count={ids.length}>
      <PlacedLabel
        {...{ ...rooms.name, middle }}
        x={TOOL_COLUMN.x}
        type={types.name}
        fit={{
          slotId: `categories.${index}.label`,
          fieldPath: ["categories", index, "label"],
        }}
      />
      <CategoryBar {...{ categoryId, ids, middle, accent }} />
      <PlacedLabel
        {...{ ...rooms.count, middle }}
        x={TALLIES.countX}
        type={types.count}
        fit={{ slotId: `categories.${index}.count`, fieldPath: ["records"] }}
      />
    </g>
  );
}
