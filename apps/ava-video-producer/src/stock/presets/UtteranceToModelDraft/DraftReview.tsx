import { RoomyLabel } from "../../primitives/RoomyLabel/RoomyLabel";
import { useRoomyType } from "../../primitives/RoomyLabel/useRoomyType";
import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { Input } from "./UtteranceToModelDraft.schema";
import type { ReactNode } from "react";

type Props = { frame: number; input: Input; accent: string };

/** The rooms of who reviews, of what they note and of what they decided. */
const ROOMS = {
  reviewer: { x: 60, y: 515, width: 400, maxLines: 3, bottom: 551 },
  note: { x: 480, y: 515, width: 420, maxLines: 3, bottom: 551 },
  status: { x: 60, y: 565, width: 810, maxLines: 2, bottom: 594 },
};

/** Review copy and acceptance reflect only the supplied human decision. */
export function DraftReview({
  frame,
  input: { review, copy },
  accent,
}: Readonly<Props>): ReactNode {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const strokeWidth = useCappedStroke("emphasis");
  const isAccepted = review.outcome === "accept";
  const status = isAccepted ? "accepted" : "pending";
  const rooms = {
    reviewer: { ...ROOMS.reviewer, text: review.reviewerLabel },
    note: { ...ROOMS.note, text: review.note },
    status: { ...ROOMS.status, text: copy[status] },
  };
  const type = useRoomyType({ step: "3xs", rooms: Object.values(rooms) });
  return (
    <g data-review="true" opacity={motion.ramp(frame, 106, motion.scale(29))}>
      <RoomyLabel
        {...{ ...rooms.reviewer, type }}
        fit={{
          slotId: "review.reviewerLabel",
          fieldPath: ["review", "reviewerLabel"],
        }}
      />
      <RoomyLabel
        {...{ ...rooms.note, type }}
        fit={{ slotId: "review.note", fieldPath: ["review", "note"] }}
      />
      <RoomyLabel
        {...{ ...rooms.status, type }}
        fit={{ slotId: "review.status", fieldPath: ["copy", status] }}
      />
      {isAccepted ? (
        <SteadyShape
          shape={{ kind: "path", d: "M875 560 L883 568 L901 548" }}
          profile={sketch.shape}
          data-acceptance="true"
          stroke={accent}
          strokeWidth={strokeWidth}
        />
      ) : undefined}
    </g>
  );
}
