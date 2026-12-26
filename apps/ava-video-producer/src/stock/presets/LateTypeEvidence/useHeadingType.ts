import { useRoomyType } from "../../primitives/RoomyLabel/useRoomyType";
import type { RoomyType } from "../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { Input } from "./LateTypeEvidence.schema";

type Room = Readonly<{
  y: number;
  bottom: number;
  width: number;
  maxLines: number;
}>;

/** The room of every label, from its usual first baseline down. */
export const HEADING_ROOMS = {
  context: { y: 30, bottom: 62, width: 880, maxLines: 2 },
  column: { y: 82, bottom: 127, width: 880, maxLines: 2 },
  /** What each of the two columns holds. */
  origin: { y: 140, bottom: 183, width: 330, maxLines: 3 },
  /** The guess over one column and the decision over the other. */
  verdict: { y: 195, bottom: 214, width: 400, maxLines: 2 },
  rows: { y: 558, bottom: 597, width: 800, maxLines: 2 },
} as const satisfies Record<string, Room>;

/** The type of every heading, as large as the theme asks and rooms allow. */
export function useHeadingType({
  copy,
  labels,
}: Readonly<Input>): Record<
  "context" | "column" | "heads" | "rows",
  RoomyType
> {
  const { context, column, origin, verdict, rows } = HEADING_ROOMS;
  return {
    context: useRoomyType({
      step: "md",
      rooms: [{ ...context, text: copy.context }],
    }),
    column: useRoomyType({
      step: "2xl",
      rooms: [{ ...column, text: labels.column }],
    }),
    heads: useRoomyType({
      step: "3xs",
      rooms: [
        { ...origin, text: copy.source },
        { ...origin, text: copy.result },
        // Both decisions are measured, so that a policy changes no size.
        ...[labels.provisional, labels.text, labels.review].map((text) => {
          return { ...verdict, text };
        }),
      ],
    }),
    rows: useRoomyType({
      step: "xs",
      rooms: [{ ...rows, text: labels.rows }],
    }),
  };
}
