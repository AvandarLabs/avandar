import { RoomyLabel } from "../../primitives/RoomyLabel/RoomyLabel";
import { useRoomyType } from "../../primitives/RoomyLabel/useRoomyType";
import { RESTRICTION_MESSAGE } from "./EffectivePermissionGrants.controls";
import type { Input } from "./EffectivePermissionGrants.schema";
import type { ReactNode } from "react";

type Props = { input: Input };

const RESOURCE = { x: 55, y: 55, bottom: 94, width: 820, maxLines: 2 };
const RESTRICTION = {
  x: 55,
  y: 112,
  bottom: 142,
  width: 620,
  maxLines: 2,
  text: RESTRICTION_MESSAGE.message,
};

/** The resource and its restriction, independent of the grants. */
export function PermissionSceneHeadings({
  input: { labels, restricted },
}: Readonly<Props>): ReactNode {
  const resource = { ...RESOURCE, text: labels.resource };
  const resourceType = useRoomyType({ step: "2xl", rooms: [resource] });
  const restrictionType = useRoomyType({ step: "xs", rooms: [RESTRICTION] });
  return (
    <g>
      <RoomyLabel
        {...resource}
        type={resourceType}
        fit={{ slotId: "labels.resource", fieldPath: ["labels", "resource"] }}
      />
      {restricted ? (
        <RoomyLabel
          {...RESTRICTION}
          type={restrictionType}
          fit={{ slotId: "restricted.label", fieldPath: ["restricted"] }}
        />
      ) : undefined}
    </g>
  );
}
