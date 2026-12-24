import { TABLES } from "./groupingPlaces";
import type { LabelRoom } from "../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { Input } from "./BoundaryRegroupingEffect.schema";

/** One of the two sums over all squares. */
export type Total = { field: "records" | "population"; count: number };

/** The room of a total's number, and under it of the word for it. */
export function getTotalRooms({
  total: { field, count },
  copy,
}: Readonly<{ total: Total; copy: Input["copy"] }>): Record<
  "count" | "word",
  LabelRoom
> {
  const { width } = TABLES;
  return {
    count: { text: String(count), width, maxLines: 1, y: 509, bottom: 522 },
    word: { text: copy[field], width, maxLines: 4, y: 535, bottom: 594 },
  };
}
