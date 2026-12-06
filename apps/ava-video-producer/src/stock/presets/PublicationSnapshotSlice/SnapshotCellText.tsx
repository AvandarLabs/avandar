import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import { SketchedShape } from "../../primitives/SketchedShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { TextFitHint } from "../../textFit/textFit.types";
import type { getSnapshotCellFromFrame } from "./getSnapshotCellFromFrame";
import type { ReactNode } from "react";

type Props = {
  scene: ReturnType<typeof getSnapshotCellFromFrame>;
  frame: number;
  slotId: string;
  fieldPath: ReadonlyArray<string | number>;
  strokeWidth: number;
};
/** Live edits receive their own visible write cue; snapshots keep old text. */
export function SnapshotCellText({
  scene,
  frame,
  slotId,
  fieldPath,
  strokeWidth,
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
        <LabelSlots
          fits={_createCellLabelFits(slotId, fieldPath, scene, strokeWidth)}
          labels={[
            [scene.value, scene.x + 8, scene.y + 23, scene.width - 16, 12, 4],
          ]}
        />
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

function _createCellLabelFits(
  slotId: string,
  fieldPath: ReadonlyArray<string | number>,
  scene: Props["scene"],
  strokeWidth: number,
): TextFitHint[] {
  return [
    {
      slotId,
      fieldPath,
      container: {
        left: scene.x,
        top: scene.y,
        width: scene.width,
        height: 72,
        radius: 0,
        stroke: strokeWidth / 2,
      },
    },
  ];
}
