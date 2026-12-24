import { GRID } from "./groupingPlaces";
import type { LabelRoom } from "../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { Input } from "./BoundaryRegroupingEffect.schema";

/** The room for a square's name, and under it for its records and people. */
export function getCellRoomsFromCell({
  label,
  row,
  records,
  population,
}: Input["cells"][number]): Record<"label" | "values", LabelRoom> {
  const top = GRID.y + row * GRID.cell;
  const width = GRID.cell - 20;
  return {
    label: { text: label, width, maxLines: 4, y: top + 23, bottom: top + 78 },
    values: {
      text: `${records} / ${population}`,
      width,
      maxLines: 2,
      y: top + 92,
      bottom: top + 100,
    },
  };
}
