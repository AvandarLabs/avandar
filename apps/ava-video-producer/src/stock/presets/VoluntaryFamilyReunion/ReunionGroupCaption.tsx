import { RoomyLabel } from "../../primitives/RoomyLabel/RoomyLabel";
import { useRoomyType } from "../../primitives/RoomyLabel/useRoomyType";
import { REUNION_PLACES } from "./reunionPlaces.constants";
import type { Input } from "./VoluntaryFamilyReunion.schema";
import type { ReactNode } from "react";

type Props = { input: Input; groupIndex: number };

const { card, groups } = REUNION_PLACES;

/** The name of a group over its card. */
export function ReunionGroupCaption({
  input,
  groupIndex,
}: Readonly<Props>): ReactNode {
  const rooms = input.groups.map(({ label }) => {
    return {
      text: label,
      width: card.width,
      maxLines: 3,
      y: 146,
      bottom: 200,
    };
  });
  return (
    <RoomyLabel
      {...rooms[groupIndex]}
      x={groups[groupIndex].cardLeft}
      type={useRoomyType({ step: "xs", rooms })}
      fit={{
        slotId: `groups.${groupIndex}.label`,
        fieldPath: ["groups", groupIndex, "label"],
      }}
    />
  );
}
