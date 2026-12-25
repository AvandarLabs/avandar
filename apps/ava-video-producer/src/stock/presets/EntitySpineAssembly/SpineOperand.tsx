import { SpineChip } from "./SpineChip";
import { SPINE_COUNT } from "./spineCues.constants";
import { SPINE_CHIPS, SPINE_ROWS } from "./spineLayout.constants";
import { useChipPlaces } from "./useChipPlaces";
import type { RoomyType } from "../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { SpineGroup } from "./getSpineGroupsFromInput";
import type { ReactNode } from "react";

type Props = {
  group: SpineGroup;
  frame: number;
  type: RoomyType;
  accent: string;
};

/** The one value that a row with many records counts right now. */
export function SpineOperand({
  group: { records, rowIndex },
  frame,
  type: { fontSize },
  accent,
}: Readonly<Props>): ReactNode {
  const record = records.find(({ cue }) => {
    return frame >= cue && frame < cue + SPINE_COUNT.step;
  });
  const getPlace = useChipPlaces(fontSize);
  if (!record) {
    return null;
  }
  const { authoredIndex, id, value } = record;
  const { width, atRow } = getPlace(String(value));
  return (
    <g data-spine-contribution={id}>
      <SpineChip
        data-contribution-body={id}
        text={String(value)}
        x={atRow}
        middle={
          SPINE_ROWS.top + rowIndex * SPINE_ROWS.pitch + SPINE_CHIPS.operand
        }
        height={SPINE_CHIPS.copyHeight}
        {...{ width, fontSize, accent }}
        fit={{
          slotId: `contributions.${authoredIndex}.value`,
          fieldPath: ["observations", authoredIndex, "value"],
        }}
      />
    </g>
  );
}
