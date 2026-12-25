import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getRequestPoseFromFrame } from "./getRequestPoseFromFrame";
import { LockCard, type LabelSource } from "./LockCard";
import { LOCK_CUES } from "./lockCues.constants";
import { LOCK_TILE } from "./lockLayout.constants";
import { LOCK_ROOMS } from "./useLockLabelTypes";
import type { RoomyType } from "../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { Input } from "./OrderedLockAcquisition.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  frame: number;
  operationIndex: number;
  requestIndex: number;
  type: RoomyType;
  accent: string;
};

/** The fields that a tile's name and ID are taken from. */
function _getSources({
  operationIndex,
  requestIndex,
  resourceIndex,
}: Readonly<{
  operationIndex: number;
  requestIndex: number;
  resourceIndex: number;
}>): { labelSource: LabelSource; idSource: LabelSource } {
  const slotId = `operations.${operationIndex}.requests.${requestIndex}`;
  return {
    labelSource: {
      slotId: `${slotId}.label`,
      fieldPath: ["resources", resourceIndex, "label"],
    },
    idSource: {
      slotId: `${slotId}.id`,
      fieldPath: ["operations", operationIndex, "requestedIds", requestIndex],
    },
  };
}

/** One key an operation asks for, in the place its turn has in the strip. */
export function LockRequestTile({
  input,
  frame,
  operationIndex,
  requestIndex,
  type,
  accent,
}: Readonly<Props>): ReactNode {
  const { color } = GraphicThemeHooks.useGraphicTokens();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const { resourceIndex, x, y } = getRequestPoseFromFrame({
    frame,
    input,
    operationIndex,
    requestIndex,
    motion,
  });
  const resource = input.resources[resourceIndex];
  return (
    <g
      data-request-resource={resource.id}
      data-request-operation={input.operations[operationIndex].id}
    >
      <LockCard
        data-request-tile={resource.id}
        resource={resource}
        card="surface"
        stroke={frame >= LOCK_CUES.land.last ? accent : color.line}
        box={{ x, y, ...LOCK_TILE }}
        room={LOCK_ROOMS.tile}
        type={type}
        inset={12}
        idY={82}
        {..._getSources({ operationIndex, requestIndex, resourceIndex })}
      />
    </g>
  );
}
