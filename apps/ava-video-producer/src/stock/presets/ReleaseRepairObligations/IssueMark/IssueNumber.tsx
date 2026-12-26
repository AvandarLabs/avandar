import { LabelInRoom } from "../../../primitives/LabelInRoom/LabelInRoom";
import { useCardInk } from "../../../primitives/RoomyLabel/useCardInk";
import { useRoomyType } from "../../../primitives/RoomyLabel/useRoomyType";
import { useNumberFit } from "./useNumberFit";
import type { Input } from "../ReleaseRepairObligations.schema";
import type { ReactNode } from "react";

type Props = Pick<Input, "issueMarks"> & {
  ordinal: number;
  /** Whether its mark hangs on the page or in the list. */
  place: "artifact" | "register";
  /** The edge the mark hangs on. */
  x: number;
  y: number;
  /** The middle of the number. */
  middle: number;
  strokeWidth: number;
};

/** The room for a number, which a notch leaves between its sides. */
const ROOM = { width: 8.5, maxLines: 1 };
/** Only what is narrower than this may be larger than usual. */
const SPARE_WIDTH = 7;

/** The number of a point inside its tab or its notch. */
export function IssueNumber({
  issueMarks,
  ordinal,
  place,
  x,
  y,
  middle,
  strokeWidth,
}: Readonly<Props>): ReactNode {
  const hasTab = issueMarks === "tabs";
  // A notch in the list has no card behind it.
  const isOnCard = hasTab || place === "artifact";
  const color = useCardInk(isOnCard ? "copy" : undefined);
  const fit = useNumberFit({ ordinal, place, x, y, hasTab, strokeWidth });
  const text = String(ordinal);
  const { fontSize } = useRoomyType({
    step: "3xs",
    rooms: [{ text, width: SPARE_WIDTH, maxLines: 1, y: 0, bottom: 4 }],
  });
  return (
    <LabelInRoom
      {...ROOM}
      {...{ text, fit, fontSize, color }}
      x={middle}
      y={y + 4}
      bottom={y + 8}
      anchor="middle"
    />
  );
}
