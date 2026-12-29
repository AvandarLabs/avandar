import { RoomLabel } from "../../../primitives/RoomyLabel/RoomLabel";
import { getCellFromFieldId } from "../getCellFromFieldId";
import { getTypeMetrics } from "../layout/layout.constants";
import type { Room, TableLayout } from "../layout/layout.types";
import type { Input } from "../RepeatingBlocksToTable.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  layout: TableLayout;
  blockIndex: number;
  fieldIndex: number;
  /** The card they are on. */
  room: Room;
};

/** A value and, beside it, the name of the section it is from. */
export function TravelingWords({
  input,
  layout: { fontSize, tagSize, rows },
  blockIndex,
  fieldIndex,
  room: { x, top, bottom },
}: Readonly<Props>): ReactNode {
  const { gap, boxPad } = getTypeMetrics(fontSize);
  const { tag, cells } = rows[blockIndex];
  const { width, words } = cells[fieldIndex];
  const { id } = input.fields[fieldIndex];
  const cell = getCellFromFieldId({ input, blockIndex, fieldId: id });
  const slotId = `values.${blockIndex}.${fieldIndex}`;
  const tagX = x + width - boxPad + gap;
  return (
    <>
      <RoomLabel
        text={cell.text}
        room={{ x: x + boxPad, width: words.width, top, bottom }}
        fit={{ slotId: `${slotId}.value`, fieldPath: cell.fieldPath }}
        card="copy"
        fontSize={fontSize}
      />
      <RoomLabel
        text={input.blocks[blockIndex].heading}
        room={{ x: tagX, width: tag.roomWidth, top, bottom }}
        fit={{
          slotId: `${slotId}.section`,
          fieldPath: ["blocks", blockIndex, "heading"],
        }}
        card="copy"
        fontSize={tagSize}
      />
    </>
  );
}
