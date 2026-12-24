import type { LabelRoom } from "../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { Input } from "./LocationUncertaintyBoundary.schema";

type Heading = "context" | "nominal" | "possible" | "unit";

/** The rooms of the headings above the map and above the two lists. */
export function getHeadingRooms(
  copy: Input["copy"],
): Record<Heading, LabelRoom> {
  const list = { width: 422, maxLines: 3 };
  return {
    context: {
      text: copy.context,
      width: 850,
      maxLines: 2,
      y: 30,
      bottom: 60,
    },
    nominal: {
      text: copy.nominal,
      width: 238,
      maxLines: 5,
      y: 78,
      bottom: 119,
    },
    possible: { ...list, text: copy.possible, y: 78, bottom: 108 },
    unit: { ...list, text: copy.unit, y: 290, bottom: 309 },
  };
}
