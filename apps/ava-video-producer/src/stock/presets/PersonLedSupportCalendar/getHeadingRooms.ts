import { PlannerPlaces } from "./plannerPlaces";
import type { LabelRoom } from "../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { Input } from "./PersonLedSupportCalendar.schema";

type PlacedRoom = LabelRoom & { x: number };

/** The rooms of the days over the lane, and of the bands beside their cells. */
export function getHeadingRooms(
  input: Input,
): Record<"days" | "timeBands", PlacedRoom[]> {
  return {
    days: input.days.map(({ label }, column) => {
      const { x, width } = PlannerPlaces.getCellBox({
        calendar: input,
        cell: { column, row: 0 },
      });
      return {
        text: label,
        x: x + 4,
        width: width - 12,
        maxLines: 4,
        y: 96,
        bottom: 130,
      };
    }),
    timeBands: input.timeBands.map(({ label }, row) => {
      const { y, height } = PlannerPlaces.getCellBox({
        calendar: input,
        cell: { column: 0, row },
      });
      return {
        text: label,
        x: 48,
        width: 112,
        maxLines: 4,
        y: y + 20,
        bottom: y + height - 8,
      };
    }),
  };
}
