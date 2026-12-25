import { RoomyLabel } from "../../primitives/RoomyLabel/RoomyLabel";
import { useFittingType, type TypeStep } from "./useFittingType";
import type { LabelRoom } from "../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { LabelCard } from "../../primitives/RoomyLabel/useCardInk";
import type { ReactNode } from "react";

type Props = LabelRoom & {
  x: number;
  step: TypeStep;
  /** The authored field it shows. */
  fieldPath: readonly string[];
  /** The card it stands on, or none when it stands on the stage. */
  card?: LabelCard;
};

/** An authored label that is sized on its own, from the top of its room. */
export function FittedLabel({
  x,
  step,
  fieldPath,
  card,
  ...room
}: Readonly<Props>): ReactNode {
  const type = useFittingType({ step, rooms: [room] });
  const fit = { slotId: fieldPath.join("."), fieldPath };
  return <RoomyLabel {...{ ...room, x, type, card, fit }} />;
}
