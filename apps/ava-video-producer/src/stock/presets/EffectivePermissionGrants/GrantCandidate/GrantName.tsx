import { RoomyLabel } from "../../../primitives/RoomyLabel/RoomyLabel";
import { useRoomyType } from "../../../primitives/RoomyLabel/useRoomyType";
import { PERMISSION_SLOTS } from "../permissionLayout.constants";
import type {
  PermissionGrant,
  PermissionPlan,
} from "../getPermissionPlanFromInput";
import type { ReactNode } from "react";

type Props = { candidate: PermissionGrant; plan: PermissionPlan };

/** The room for a name at the foot of its column. */
const ROOM = {
  y: 486,
  bottom: 592,
  width: PERMISSION_SLOTS.width,
  maxLines: 6,
};

/** The authored name of a grant, set at one size for all grants. */
export function GrantName({
  candidate: { grant, index, x },
  plan,
}: Readonly<Props>): ReactNode {
  const type = useRoomyType({
    step: "3xs",
    rooms: plan.grants.map((other) => {
      return { ...ROOM, text: other.grant.label };
    }),
  });
  return (
    <RoomyLabel
      {...ROOM}
      x={x - ROOM.width / 2}
      text={grant.label}
      type={type}
      fit={{
        slotId: `grants.${index}.label`,
        fieldPath: ["grants", index, "label"],
      }}
    />
  );
}
