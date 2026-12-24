import { CueFadeIn } from "../../../primitives/CueFadeIn/CueFadeIn";
import { RoomyLabel } from "../../../primitives/RoomyLabel/RoomyLabel";
import { useRoomyType } from "../../../primitives/RoomyLabel/useRoomyType";
import { PERMISSION_CUES } from "../permissionCues.constants";
import { PERMISSION_RESULT } from "../permissionLayout.constants";
import { PERMISSION_WORDS } from "../permissionWords.constants";
import type { Input } from "../EffectivePermissionGrants.schema";
import type { PermissionPlan } from "../getPermissionPlanFromInput";
import type { ReactNode } from "react";

type Props = Pick<PermissionPlan, "effective"> &
  Pick<Input, "labels"> & { frame: number };

const SIDE = { x: PERMISSION_RESULT.wordsLeft, width: 200 };
const HEADING = {
  ...SIDE,
  y: 494,
  bottom: 503,
  maxLines: 1,
  text: PERMISSION_WORDS.effective,
};
const ROLE = { ...SIDE, y: 521, bottom: 592, maxLines: 4 };

/**
 * Names the ring beside its waiting place, and there the role it came to. A
 * ring that stays on the lowest line has its word as soon as it is there.
 */
export function EffectiveWords({
  effective,
  labels,
  frame,
}: Readonly<Props>): ReactNode {
  const { climb, compare, compareEnd, climbEnd } = PERMISSION_CUES;
  const isNone = effective === "none";
  const role = { ...ROLE, text: labels[effective] };
  const headingType = useRoomyType({ step: "3xs", rooms: [HEADING] });
  const roleType = useRoomyType({ step: "md", rooms: [role] });
  return (
    <>
      <RoomyLabel
        {...HEADING}
        type={headingType}
        fit={{ slotId: "effective.label", fieldPath: ["grants"] }}
      />
      <CueFadeIn
        frame={frame}
        cue={isNone ? climb : compare}
        last={isNone ? climbEnd : compareEnd}
        step="press"
      >
        <RoomyLabel
          {...role}
          type={roleType}
          fit={{ slotId: "result.label", fieldPath: ["labels", effective] }}
        />
      </CueFadeIn>
    </>
  );
}
