import { Motion } from "../../../motion";
import { getPacedProgress } from "../../primitives/CueFadeIn/getPacedProgress";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { SpineChip } from "./SpineChip";
import { SPINE_CUES } from "./spineCues.constants";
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

/** The sum of a row so far, which goes along the row once it is complete. */
export function SpineSum({
  group: { entityId, isCounted, records, rowIndex },
  frame,
  type: { fontSize },
  accent,
}: Readonly<Props>): ReactNode {
  const getPlace = useChipPlaces(fontSize);
  const motion = GraphicThemeHooks.useGraphicMotion();
  const counted = records.filter(({ cue }) => {
    return frame >= (isCounted ? cue : SPINE_CUES.sum);
  });
  if (counted.length === 0) {
    return null;
  }
  const { sum } = counted[counted.length - 1];
  const { width, atRow } = getPlace(String(sum));
  return (
    <g data-spine-sum={entityId}>
      <SpineChip
        text={String(sum)}
        x={Motion.mix({
          t: getPacedProgress({ frame, motion, move: SPINE_CUES.attach }),
          from: atRow,
          to: SPINE_ROWS.valueX - SPINE_CHIPS.inset,
        })}
        middle={SPINE_ROWS.top + rowIndex * SPINE_ROWS.pitch + SPINE_ROWS.track}
        height={SPINE_CHIPS.sumHeight}
        {...{ width, fontSize, accent }}
        fit={{
          slotId: `entities.${rowIndex}.value`,
          fieldPath: ["observations"],
        }}
      />
    </g>
  );
}
