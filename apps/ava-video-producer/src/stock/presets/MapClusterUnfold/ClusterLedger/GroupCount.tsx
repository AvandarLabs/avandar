import { LabelInRoom } from "../../../primitives/LabelInRoom/LabelInRoom";
import { useCardInk } from "../../../primitives/RoomyLabel/useCardInk";
import { useCopyFill } from "../../../primitives/RoomyLabel/useCopyFill";
import { CountRing } from "../CountRing";
import {
  GROUP_LIST,
  LOCATION_BADGE_RADIUS,
} from "../MapClusterUnfold.constants";
import { getMemberKeys } from "../useClusterScene/getMemberKeys";
import type { ClusterScene } from "../useClusterScene/useClusterScene";
import type { ReactNode } from "react";

type Props = {
  index: number;
  /** Its points, as indexes in the input. */
  members: number[];
  /** The left edge of its column. */
  x: number;
  scene: ClusterScene;
  accent: string;
};

/** From a baseline to the middle of figures, as a share of the type size. */
const FIGURE_MIDDLE = 0.36;
/** From the ring to the numbers of the points. */
const KEYS_GAP = 8;

/**
 * The count of one group, in the ring that stands on the map as well, and the
 * numbers of its points. They tie the group to its place on the map, also
 * where two groups share one.
 */
export function GroupCount({
  index,
  members,
  x,
  scene: { paint, keySize: fontSize },
  accent,
}: Readonly<Props>): ReactNode {
  const color = useCardInk("copy");
  const { countY: cy, columnWidth } = GROUP_LIST;
  const radius = LOCATION_BADGE_RADIUS;
  const line = {
    y: cy + FIGURE_MIDDLE * fontSize,
    maxLines: 1,
    bottom: cy + radius,
    fontSize,
  };
  const fieldPath = ["clusters", index];
  const keysLeft = 2 * radius + KEYS_GAP;
  return (
    <g>
      <CountRing
        {...{ x: x + radius, y: cy, accent }}
        strokeWidth={paint.lineWidth}
      />
      <LabelInRoom
        {...line}
        text={String(members.length)}
        x={x + radius}
        anchor="middle"
        width={2 * radius}
        color={color}
        fit={{ slotId: `clusters.${index}.count`, fieldPath }}
      />
      <LabelInRoom
        {...line}
        text={getMemberKeys([members])}
        x={x + keysLeft}
        width={columnWidth - keysLeft}
        fit={{ slotId: `clusters.${index}.keys`, fieldPath }}
      />
    </g>
  );
}
