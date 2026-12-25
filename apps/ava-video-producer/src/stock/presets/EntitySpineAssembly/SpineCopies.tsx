import { CueFadeIn } from "../../primitives/CueFadeIn/CueFadeIn";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getCopyPoseFromFrame } from "./getCopyPoseFromFrame";
import { SpineChip } from "./SpineChip";
import { SPINE_CUES } from "./spineCues.constants";
import { SPINE_CHIPS } from "./spineLayout.constants";
import { useChipPlaces } from "./useChipPlaces";
import type { RoomyType } from "../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { SpineGroup } from "./getSpineGroupsFromInput";
import type { ReactNode } from "react";

type Props = {
  group: SpineGroup;
  frame: number;
  type: RoomyType;
  /** Whether the copies come from their records or show up in their row. */
  hasSource: boolean;
  accent: string;
};

/** A copy of each value of a row, until one sum takes their place. */
export function SpineCopies({
  group,
  frame,
  type: { fontSize },
  hasSource,
  accent,
}: Readonly<Props>): ReactNode {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const getPlace = useChipPlaces(fontSize);
  if (frame >= SPINE_CUES.sum) {
    return null;
  }
  return (
    <CueFadeIn frame={frame} {...SPINE_CUES.copy} step="reveal">
      {group.records.map(({ id, authoredIndex, value }, rank) => {
        const { width, atRow } = getPlace(String(value));
        const pose = getCopyPoseFromFrame({
          ...{ frame, motion, group, rank, hasSource, atRow },
        });
        return (
          <g key={id} data-spine-contribution={id}>
            <SpineChip
              data-contribution-body={id}
              text={String(value)}
              height={SPINE_CHIPS.copyHeight}
              {...{ ...pose, width, fontSize, accent }}
              fit={{
                slotId: `contributions.${authoredIndex}.value`,
                fieldPath: ["observations", authoredIndex, "value"],
              }}
            />
          </g>
        );
      })}
    </CueFadeIn>
  );
}
