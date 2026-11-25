import { Motion } from "../../../motion";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { EffectivePermissionGrantsShared } from "./EffectivePermissionGrantsShared";
import { PermissionCheckedSlot } from "./PermissionCheckedSlot";
import type { ReactNode } from "react";

type Props = {
  slotId: string;
  frame: number;
};
/** The verdict, appearing once the result has risen. */
export function PermissionVerdict({
  slotId,
  frame,
}: Readonly<Props>): ReactNode {
  const motion = GraphicThemeHooks.useGraphicMotion();
  return (
    <g
      opacity={Motion.ramp({
        frame,
        at: 139,
        dur: motion.scale(EffectivePermissionGrantsShared.VERDICT_FRAMES),
        easing: motion.reveal.easing,
      })}
    >
      <PermissionCheckedSlot slotId={slotId} />
    </g>
  );
}
