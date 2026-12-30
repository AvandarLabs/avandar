import { RoomyLabel } from "../../../primitives/RoomyLabel/RoomyLabel";
import { useRoomyType } from "../../../primitives/RoomyLabel/useRoomyType";
import { getPermissionLineY } from "../getPermissionLineY";
import { PERMISSION_CUES } from "../permissionCues.constants";
import { PERMISSION_REQUIRED } from "../permissionLayout.constants";
import type { Input } from "../EffectivePermissionGrants.schema";
import type { PermissionPlan } from "../getPermissionPlanFromInput";
import type { ReactNode } from "react";

type Props = Pick<PermissionPlan, "verdict" | "required"> &
  Pick<Input, "labels"> & { frame: number };

/** The room for the verdict, under the line of the required role. */
const ROOM = { y: 29, bottom: 84, maxLines: 4 };

/** The verdict, whole on its cue, beside the two marks it follows from. */
export function PermissionVerdict({
  verdict,
  required,
  labels,
  frame,
}: Readonly<Props>): ReactNode {
  const lineY = getPermissionLineY(required);
  const room = {
    x: PERMISSION_REQUIRED.wordsLeft,
    y: lineY + ROOM.y,
    bottom: lineY + ROOM.bottom,
    width: PERMISSION_REQUIRED.wordsWidth,
    maxLines: ROOM.maxLines,
    text: labels[verdict],
  };
  const type = useRoomyType({ step: "xl", rooms: [room] });
  return frame < PERMISSION_CUES.verdict ? null : (
    <RoomyLabel
      {...room}
      type={type}
      fit={{ slotId: `labels.${verdict}`, fieldPath: ["labels", verdict] }}
    />
  );
}
