import { RoomyLabel } from "../../../primitives/RoomyLabel/RoomyLabel";
import { useRoomyType } from "../../../primitives/RoomyLabel/useRoomyType";
import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getPermissionLineY } from "../getPermissionLineY";
import { PERMISSION_LINES } from "../permissionLayout.constants";
import { PermissionRoles } from "../PermissionRoles";
import type { Input } from "../EffectivePermissionGrants.schema";
import type { ReactNode } from "react";

type Props = { input: Input };

/** The room for the word of a role, from its own line down. */
const ROOM = { x: 55, width: 145, maxLines: 5, drop: 5, depth: 78 };

/** Every role has a line of its own with its whole authored word. */
export function PermissionRanks({ input }: Readonly<Props>): ReactNode {
  const { color, sketch } = GraphicThemeHooks.useGraphicTokens();
  const strokeWidth = useCappedStroke("hairline");
  const { x, width, maxLines, drop, depth } = ROOM;
  const { left, right } = PERMISSION_LINES;
  const rooms = PermissionRoles.values.map((role) => {
    const lineY = getPermissionLineY(role);
    const [y, bottom] = [lineY + drop, lineY + depth];
    return { x, y, bottom, width, maxLines, text: input.labels[role] };
  });
  const type = useRoomyType({ step: "xs", rooms });
  return (
    <g>
      {PermissionRoles.values.map((role, index) => {
        return (
          <g key={role}>
            <SteadyShape
              shape={{
                kind: "path",
                d: `M${left} ${getPermissionLineY(role)} H${right}`,
              }}
              profile={sketch.shape}
              stroke={color.line}
              strokeWidth={strokeWidth}
            />
            <RoomyLabel
              {...rooms[index]}
              type={type}
              fit={{ slotId: `labels.${role}`, fieldPath: ["labels", role] }}
            />
          </g>
        );
      })}
    </g>
  );
}
