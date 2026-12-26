import { BlockCaption } from "./BlockCaption";
import type { RoomyType } from "../../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { Input } from "../ProtectedWorkBoundary.schema";
import type { CaptionRows } from "../useCaptionRows";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  index: number;
  type: RoomyType;
  rows: CaptionRows;
};

/** The words under the zone of a block: its name, and what it is for. */
export function BlockCaptions({
  input: { slots, labels, showSlotLabels },
  index,
  type: { fontSize },
  rows,
}: Readonly<Props>): ReactNode {
  const { id, kind, label } = slots[index];
  const place = { index, numBlocks: slots.length, fontSize };
  return (
    <>
      {showSlotLabels ? (
        <g data-slot-label={id}>
          <BlockCaption {...place} text={label} row={rows.name} />
        </g>
      ) : null}
      <BlockCaption
        {...place}
        text={labels[kind]}
        kind={kind}
        row={rows.kind}
      />
    </>
  );
}
