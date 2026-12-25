import { LabelInRoom } from "../../primitives/LabelInRoom/LabelInRoom";
import { EmptySlot } from "./EmptySlot/EmptySlot";
import type { RoomyType } from "../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { ReactNode } from "react";

type Props = { accent: string; text: string; word: RoomyType };

const SAMPLE = { left: 624, top: 517, width: 40, height: 26 };
const WELL = { x: SAMPLE.left + 13, y: SAMPLE.top + 13, radius: 6 };
const WORDS = { x: 676, y: 535, width: 244, maxLines: 3, bottom: 575 };

/** A small slot with the outline of a missing component, and what it means. */
export function MissingKey({ accent, text, word }: Readonly<Props>): ReactNode {
  return (
    <>
      <g data-missing-sample="true">
        <EmptySlot {...{ accent, box: SAMPLE, well: WELL }} isMissing />
      </g>
      <LabelInRoom
        {...{ ...WORDS, text }}
        y={WORDS.y + word.drop}
        fontSize={word.fontSize}
        fit={{ slotId: "labels.missing", fieldPath: ["labels", "missing"] }}
      />
    </>
  );
}
