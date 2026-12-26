import { RoomLabel } from "../../primitives/RoomyLabel/RoomLabel";
import type { LabelCard } from "../../primitives/RoomyLabel/useCardInk";
import type { Room, TableLayout } from "./layout/layout.types";
import type { Input } from "./RepeatingBlocksToTable.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  blockIndex: number;
  layout: TableLayout;
  room: Room;
  /** Tells the section's own name from the name of its row. */
  place: "section" | "row";
  card?: LabelCard;
};

/** The name of a section, after its number when the input asks for one. */
export function NumberedName({
  input: { blocks, showBlockNumbers },
  blockIndex,
  layout: { ordinalWidth, fontSize },
  room,
  place,
  card,
}: Readonly<Props>): ReactNode {
  const slotId = `${place}s.${blockIndex}`;
  return (
    <>
      {showBlockNumbers ? (
        <g data-block-number={blockIndex + 1}>
          <RoomLabel
            text={String(blockIndex + 1)}
            room={{ ...room, x: room.x - ordinalWidth, width: ordinalWidth }}
            fit={{
              slotId: `${slotId}.number`,
              fieldPath: ["blocks", blockIndex],
            }}
            {...{ fontSize, card }}
          />
        </g>
      ) : undefined}
      <RoomLabel
        text={blocks[blockIndex].heading}
        fit={{
          slotId: `${slotId}.heading`,
          fieldPath: ["blocks", blockIndex, "heading"],
        }}
        {...{ room, fontSize, card }}
      />
    </>
  );
}
