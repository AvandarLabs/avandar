import { SketchedShape } from "../../primitives/SketchedShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { PermissionCheckedSlot } from "./PermissionCheckedSlot";
import { PermissionRoles } from "./PermissionRoles";
import type { ReactNode } from "react";

/** Every role occupies a stable rank with its complete authored label. */
export function PermissionRanks(): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  return (
    <g>
      {" "}
      {PermissionRoles.values.map((role) => {
        return (
          <g key={role}>
            <SketchedShape
              shape={{
                kind: "path",
                d: `M210 ${440 - PermissionRoles.rank[role] * 90} H820`,
              }}
              profile={tokens.sketch.shape}
              stroke={tokens.color.line}
            />
            <PermissionCheckedSlot slotId={`labels.${role}`} />
          </g>
        );
      })}
    </g>
  );
}
