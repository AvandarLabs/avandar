import { RoomyLabel } from "../../primitives/RoomyLabel/RoomyLabel";
import { useRoomyType } from "../../primitives/RoomyLabel/useRoomyType";
import { CARD_ROOMS } from "./suppressionPlaces.constants";
import type { LabelCard } from "../../primitives/RoomyLabel/useCardInk";
import type { CardPlace } from "./getCardPlace";
import type { ReactNode } from "react";

type Props = {
  name: string;
  index: number;
  side: "local" | "public";
  place: CardPlace;
  /** The card it stands on, or none when it stands on the stage. */
  card?: LabelCard;
};

/** The name of a cell at the top of its card. */
export function CellName({
  name,
  index,
  side,
  place: { x, y },
  card,
}: Readonly<Props>): ReactNode {
  const { nameX, nameWidth, nameY, nameBottom } = CARD_ROOMS;
  const room = {
    text: name,
    width: nameWidth,
    maxLines: 3,
    y: y + nameY,
    bottom: y + nameBottom,
  };
  const type = useRoomyType({ step: "3xs", rooms: [room] });
  return (
    <RoomyLabel
      {...{ ...room, type, card }}
      x={x + nameX}
      fit={{
        slotId: `cells.${index}.${side}.label`,
        fieldPath: ["cells", index, "label"],
      }}
    />
  );
}
