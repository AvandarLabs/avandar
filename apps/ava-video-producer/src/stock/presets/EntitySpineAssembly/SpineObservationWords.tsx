import { useCardInk } from "../../primitives/RoomyLabel/useCardInk";
import { FIGURES_WIDTH } from "./getLineRole";
import { SpineLine } from "./SpineLine";
import { SpineLiteral } from "./SpineLiteral";
import type { RoomyType } from "../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { TextFitContainer } from "../../textFit/textFit.types";
import type { SpineRecord } from "./getSpineGroupsFromInput";
import type { ReactNode } from "react";

type Props = {
  record: SpineRecord;
  type: RoomyType;
  /** The inside of the record. */
  container: TextFitContainer;
};

/** The words of a record: its ID, its place and its value. */
const WORDS = { inset: 10, room: 195, id: 14, entityId: 32, value: 50 };

/** Everything a record says, each on its own line. */
export function SpineObservationWords({
  record: { authoredIndex, entityId, id, value },
  type: { fontSize },
  container,
}: Readonly<Props>): ReactNode {
  const ink = useCardInk("surface");
  const x = container.left + WORDS.inset;
  const getFit = (field: "id" | "entityId" | "value") => {
    const slotId = `observations.${authoredIndex}.${field}`;
    const fieldPath = ["observations", authoredIndex, field];
    return { slotId, fieldPath, container };
  };
  return (
    <>
      {(["id", "entityId"] as const).map((field) => {
        return (
          <SpineLiteral
            key={field}
            value={field === "id" ? id : entityId}
            x={x}
            y={container.top + WORDS[field]}
            room={WORDS.room}
            color={ink}
            fit={getFit(field)}
          />
        );
      })}
      <SpineLine
        text={String(value)}
        x={x}
        y={container.top + WORDS.value}
        width={FIGURES_WIDTH}
        room={FIGURES_WIDTH}
        fontSize={fontSize}
        card="surface"
        fit={getFit("value")}
      />
    </>
  );
}
