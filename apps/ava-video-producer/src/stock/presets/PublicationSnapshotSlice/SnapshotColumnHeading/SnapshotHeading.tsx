import { Motion } from "../../../../motion";
import { LabelSlots } from "../../../primitives/LabelSlots/LabelSlots";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { usePublishedSnapshotBox } from "../usePublishedSnapshotBox";
import type { ReactNode } from "react";

type Props = {
  label: string;
  x: number;
  width: number;
  frame: number;
  columnIndex: number;
};
/** The heading copied into the snapshot, settling onto its row. */
export function SnapshotHeading({
  label,
  x,
  width,
  frame,
  columnIndex,
}: Readonly<Props>): ReactNode {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const container = usePublishedSnapshotBox();
  return (
    <g opacity={motion.ramp(frame, 56, motion.scale(1))}>
      <LabelSlots
        fits={[
          {
            slotId: `snapshot.columns.${columnIndex}.label`,
            fieldPath: ["table", "columns", columnIndex, "label"],
            container,
          },
        ]}
        labels={[
          [
            label,
            x,
            Motion.mix({
              t: motion.ramp(frame, 92, motion.scale(3), motion.travel.easing),
              from: 156,
              to: 176,
            }),
            width,
            12,
            4,
          ],
        ]}
      />
    </g>
  );
}
