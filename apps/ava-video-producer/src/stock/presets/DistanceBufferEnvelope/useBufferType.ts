import { useRoomyType } from "../../primitives/RoomyLabel/useRoomyType";
import { ROWS } from "./bufferLayout.constants";
import type { RoomyType } from "../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { Input } from "./DistanceBufferEnvelope.schema";

type Room = Readonly<{
  y: number;
  bottom: number;
  width: number;
  maxLines: number;
}>;

/** The room of every heading, from its usual first baseline down. */
export const HEADING_ROOMS = {
  context: { y: 30, bottom: 62, width: 880, maxLines: 2 },
  qualifier: { y: 78, bottom: 115, width: 880, maxLines: 2 },
  origin: { y: 128, bottom: 158, width: 370, maxLines: 2 },
  /** What the table and the result hold. */
  column: { y: 128, bottom: 187, width: 230, maxLines: 4 },
  /** What the numbers mean, and what the result means. */
  detail: { y: 200, bottom: 250, width: 230, maxLines: 4 },
  radius: { y: 170, bottom: 179, width: 290, maxLines: 1 },
  outside: { y: 580, bottom: 597, width: 860, maxLines: 1 },
} as const satisfies Record<string, Room>;

/** The widths of a location's name in the table and in the result. */
export const NAME_WIDTHS = {
  /** Up to the distances. */
  source: 140,
  /** Up to the edge of the stage. */
  result: 200,
} as const;

/** The room of a location's name in a row. */
export function getNameRoom({
  row,
  width,
}: Readonly<{ row: number; width: number }>): Room {
  const y = ROWS.y + row * ROWS.pitch;
  return { y, bottom: y + 35, width, maxLines: 3 };
}

/** The type of every label, as large as the theme asks and rooms allow. */
export function useBufferType({
  copy,
  labels,
  origin,
  radiusUnits,
  locations,
}: Readonly<Input>): Record<
  "context" | "qualifier" | "heads" | "names",
  RoomyType
> {
  const rooms = HEADING_ROOMS;
  const names = locations.flatMap(({ label }) => {
    return label.trim() === ""
      ? []
      : Object.values(NAME_WIDTHS).map((width) => {
          return { ...getNameRoom({ row: 0, width }), text: label };
        });
  });
  return {
    context: useRoomyType({
      step: "md",
      rooms: [{ ...rooms.context, text: copy.context }],
    }),
    qualifier: useRoomyType({
      step: "xs",
      rooms: [{ ...rooms.qualifier, text: labels.qualifier }],
    }),
    heads: useRoomyType({
      step: "3xs",
      rooms: [
        { ...rooms.origin, text: origin.label },
        { ...rooms.column, text: copy.source },
        { ...rooms.column, text: copy.result },
        { ...rooms.detail, text: labels.unit },
        { ...rooms.detail, text: labels.inside },
        { ...rooms.radius, text: `r = ${radiusUnits}` },
        { ...rooms.outside, text: labels.outside },
      ],
    }),
    names: useRoomyType({ step: "3xs", rooms: names }),
  };
}
