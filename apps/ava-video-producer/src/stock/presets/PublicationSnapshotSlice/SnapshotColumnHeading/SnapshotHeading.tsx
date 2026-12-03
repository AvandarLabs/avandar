import { Motion } from "../../../../motion";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { SnapshotCheckedText } from "../SnapshotCheckedText";
import type { ReactNode } from "react";

type Props = {
  slotId: string;
  frame: number;
};
/** The heading copied into the snapshot, settling onto its row. */
export function SnapshotHeading({ slotId, frame }: Readonly<Props>): ReactNode {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const y = Motion.mix({
    t: motion.ramp(frame, 92, motion.scale(3), motion.travel.easing),
    from: 156,
    to: 176,
  });
  return (
    <g opacity={motion.ramp(frame, 56, motion.scale(1))}>
      <g>
        <SnapshotCheckedText slotId={slotId} y={y} />
      </g>
    </g>
  );
}
