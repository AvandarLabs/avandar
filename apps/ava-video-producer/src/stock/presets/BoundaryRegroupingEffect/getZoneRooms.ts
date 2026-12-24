import { GRID, TABLES } from "./groupingPlaces";
import type { LabelRoom } from "../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { Input } from "./BoundaryRegroupingEffect.schema";
import type { getGroupingFromCells } from "./getGroupingFromCells";

/** The width that a zone's footprint takes beside its name. */
export const FOOTPRINT_WIDTH = 40;

/**
 * The room of a zone's name, its records and people, and its value. A rate is
 * one run with its base, such as "15 per 100".
 */
export function getZoneRooms({
  zone,
  input: { measure, copy, rateBase },
}: Readonly<{
  zone: ReturnType<typeof getGroupingFromCells>[number];
  input: Input;
}>): Record<"label" | "fraction" | "value", LabelRoom> {
  const top = GRID.y + zone.zoneIndex * TABLES.row;
  const beside = { width: TABLES.width - FOOTPRINT_WIDTH };
  return {
    label: {
      ...beside,
      text: zone.label,
      maxLines: 3,
      y: top + 11,
      bottom: top + 32,
    },
    fraction: {
      ...beside,
      text: `${zone.records} / ${zone.population}`,
      maxLines: 2,
      y: top + 44,
      bottom: top + 50,
    },
    value: {
      width: TABLES.width,
      text:
        measure === "count"
          ? String(zone.value)
          : `${zone.value} ${copy.per} ${rateBase}`,
      maxLines: 5,
      y: top + 64,
      bottom: top + 104,
    },
  };
}
