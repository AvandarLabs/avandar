import { RoomyLabel } from "../../../primitives/RoomyLabel/RoomyLabel";
import { useRoomyType } from "../../../primitives/RoomyLabel/useRoomyType";
import { getPermissionLineY } from "../getPermissionLineY";
import { PERMISSION_SLOTS } from "../permissionLayout.constants";
import { PERMISSION_WORDS } from "../permissionWords.constants";
import type { ExclusionReason } from "../getExclusionReasons";
import type {
  PermissionGrant,
  PermissionPlan,
} from "../getPermissionPlanFromInput";
import type { ReactNode } from "react";

type Props = { candidate: PermissionGrant; plan: PermissionPlan };

/** The places under a grant, for a first reason and one after it. */
const PLACES = [
  { y: 30, bottom: 57, maxLines: 3 },
  { y: 67, bottom: 84, maxLines: 2 },
];
/** Up to the next column, where the longest reason needs it. */
const WIDTH = PERMISSION_SLOTS.pitch - 2;
/** What a reason was read from. */
const FIELDS: Record<ExclusionReason, "kind" | "eligible"> = {
  restricted: "kind",
  ineligible: "eligible",
};

/** Every reason for which a grant does not count, under the grant itself. */
export function GrantReasons({
  candidate: { grant, index, x, reasons },
  plan,
}: Readonly<Props>): ReactNode {
  const type = useRoomyType({
    step: "3xs",
    rooms: plan.grants.flatMap((other) => {
      return other.reasons.map((reason, place) => {
        const text = PERMISSION_WORDS[reason];
        return { ...PLACES[place], width: WIDTH, text };
      });
    }),
  });
  const lineY = getPermissionLineY(grant.role);
  return reasons.map((reason, place) => {
    const { y, bottom, maxLines } = PLACES[place];
    return (
      <RoomyLabel
        key={reason}
        text={PERMISSION_WORDS[reason]}
        x={x - PERMISSION_SLOTS.width / 2}
        y={lineY + y}
        bottom={lineY + bottom}
        width={WIDTH}
        maxLines={maxLines}
        type={type}
        fit={{
          slotId: `grants.${index}.${reason}`,
          fieldPath: ["grants", index, FIELDS[reason]],
        }}
      />
    );
  });
}
