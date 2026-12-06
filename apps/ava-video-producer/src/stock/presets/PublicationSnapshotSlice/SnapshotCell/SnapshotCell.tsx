import { Motion } from "../../../../motion";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getSnapshotCellFromFrame } from "../getSnapshotCellFromFrame";
import { SnapshotCellText } from "../SnapshotCellText";
import { SnapshotCellFrame } from "./SnapshotCellFrame";
import type { Input } from "../PublicationSnapshotSlice.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  frame: number;
  accent: string;
  rowIndex: number;
  columnIndex: number;
  snapshot: boolean;
};
/**
 * Selected cell copies carry pre-edit values into a distinct revision frame.
 */
export function SnapshotCell(props: Readonly<Props>): ReactNode {
  const { frame, accent, rowIndex, columnIndex, snapshot } = props;
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const scene = getSnapshotCellFromFrame({ ...props, motion });
  if (!scene.isVisible) {
    return undefined;
  }
  const strokeWidth = _getCellStrokeWidth({
    selected: scene.selected,
    frame,
    diagonal: rowIndex + columnIndex,
    tokens,
    scales,
    motion,
  });
  return (
    <g opacity={snapshot ? scene.copyOpacity : 1}>
      <SnapshotCellFrame
        scene={scene}
        snapshot={snapshot}
        strokeWidth={strokeWidth}
        accent={accent}
      />
      <SnapshotCellText
        scene={scene}
        frame={frame}
        strokeWidth={strokeWidth}
        slotId={`${snapshot ? "snapshot" : "source"}.cells.${rowIndex}.${columnIndex}`}
        fieldPath={
          scene.isEdited
            ? ["liveEdit", "value"]
            : ["table", "rows", rowIndex, "cells", columnIndex]
        }
      />
    </g>
  );
}

function _getCellStrokeWidth({
  selected,
  frame,
  diagonal,
  tokens,
  scales,
  motion,
}: Readonly<{
  selected: boolean;
  frame: number;
  diagonal: number;
  tokens: ReturnType<typeof GraphicThemeHooks.useGraphicTokens>;
  scales: ReturnType<typeof GraphicThemeHooks.useGraphicShapeScales>;
  motion: ReturnType<typeof GraphicThemeHooks.useGraphicMotion>;
}>): number {
  return scales.stroke(
    selected
      ? Motion.mix({
          t: motion.ramp(
            frame,
            13 + diagonal * motion.stagger.list,
            motion.scale(22),
          ),
          from: tokens.stroke.hairline,
          to: tokens.stroke.default,
        })
      : tokens.stroke.hairline,
  );
}
