import { SketchedShape } from "../../primitives/SketchedShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { SnapshotCheckedText } from "./SnapshotCheckedText";
import type { getSnapshotCellFromFrame } from "./getSnapshotCellFromFrame";
import type { ReactNode } from "react";

type Props = {
  scene: ReturnType<typeof getSnapshotCellFromFrame>;
  frame: number;
  slotId: string;
};
/** Live edits receive their own visible write cue; snapshots keep old text. */
export function SnapshotCellText({
  scene,
  frame,
  slotId,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  return (
    <g>
      <g
        opacity={
          scene.isEditTarget
            ? scene.isEdited
              ? motion.reveal(frame, 117)
              : 1 - motion.ramp(frame, 96, motion.scale(14))
            : 1
        }
      >
        <g>
          <SnapshotCheckedText slotId={slotId} y={scene.y + 23} />
        </g>
      </g>
      {scene.isEdited ? (
        <SketchedShape
          shape={{
            kind: "path",
            d: `M${scene.x + 5} ${scene.y + 66} h${(scene.width - 10) * motion.ramp(frame, 117, motion.scale(22))}`,
          }}
          profile={tokens.sketch.shape}
          stroke={tokens.color.highlight}
          strokeWidth={scales.stroke(tokens.stroke.emphasis)}
        />
      ) : undefined}
    </g>
  );
}
