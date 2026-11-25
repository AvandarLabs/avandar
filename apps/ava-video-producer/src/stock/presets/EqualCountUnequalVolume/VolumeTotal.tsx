import { Motion } from "../../../motion";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { VolumeCheckedText } from "./VolumeCheckedText";
import type { Input } from "./EqualCountUnequalVolume.schema";
import type { ReactNode } from "react";

type Props = {
  group: Input["groups"][number];
  groupIndex: number;
  frame: number;
};
/** Frames a shelf total takes to fade in. */
const TOTAL_FRAMES = 34;
/** Exact collection sum shown in the authored common display unit. */
export function VolumeTotal({
  group,
  groupIndex,
  frame,
}: Readonly<Props>): ReactNode {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const total = group.items.reduce((sum, item) => {
    return sum + item.bytes;
  }, 0);
  return frame >= 111 ? (
    <g
      opacity={Motion.ramp({
        frame,
        at: 111,
        dur: motion.scale(TOTAL_FRAMES),
        easing: motion.reveal.easing,
      })}
      data-total-bytes={total}
    >
      <g>
        <VolumeCheckedText slotId={`groups.${groupIndex}.totalLabel`} />
        <VolumeCheckedText slotId={`groups.${groupIndex}.totalValue`} />
      </g>
    </g>
  ) : null;
}
