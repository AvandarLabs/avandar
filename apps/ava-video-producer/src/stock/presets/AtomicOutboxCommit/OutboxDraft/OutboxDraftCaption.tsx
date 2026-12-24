import { RoomyLabel } from "../../../primitives/RoomyLabel/RoomyLabel";
import { useRoomyType } from "../../../primitives/RoomyLabel/useRoomyType";
import { OUTBOX_CARD } from "../outboxLayout.constants";
import type { TextFitContainer } from "../../../textFit/textFit.types";
import type { OutboxSide } from "../outboxLayout.constants";
import type { ReactNode } from "react";

type Props = { text: string; side: OutboxSide; box: TextFitContainer };

/** Its room on the card, from the upper edge down. */
const PLACE = { first: 22, end: 55 };

/** The word that says a card is still a draft. */
export function OutboxDraftCaption({
  text,
  side,
  box,
}: Readonly<Props>): ReactNode {
  const room = {
    text,
    y: box.top + PLACE.first,
    bottom: box.top + PLACE.end,
    width: OUTBOX_CARD.wordsWidth,
    maxLines: 3,
  };
  const type = useRoomyType({ step: "3xs", rooms: [room] });
  return (
    <RoomyLabel
      {...room}
      x={box.left + OUTBOX_CARD.inset}
      type={type}
      fit={{
        slotId: `proposal.${side}.pending`,
        fieldPath: ["labels", "pending"],
      }}
    />
  );
}
