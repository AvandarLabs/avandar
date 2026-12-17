import { Motion } from "../../../../motion";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getSnapshotCellFromFrame } from "../getSnapshotCellFromFrame";
import { SnapshotCellText } from "../SnapshotCellText";
import { SnapshotCellFrame } from "./SnapshotCellFrame";
import type { TextSlotIdentity } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { TextFitContainer } from "../../../textFit/textFit.types";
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
type GetCellStrokeWidthOptions = {
  selected: boolean;
  frame: number;
  diagonal: number;
  tokens: ReturnType<typeof GraphicThemeHooks.useGraphicTokens>;
  scales: ReturnType<typeof GraphicThemeHooks.useGraphicShapeScales>;
  motion: ReturnType<typeof GraphicThemeHooks.useGraphicMotion>;
};

function _getCellStrokeWidth({
  selected,
  frame,
  diagonal,
  tokens,
  scales,
  motion,
}: Readonly<GetCellStrokeWidthOptions>): number {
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

function _getCellIdentity({
  rowIndex,
  columnIndex,
  snapshot,
  isEdited,
}: Readonly<
  Pick<Props, "rowIndex" | "columnIndex" | "snapshot"> & { isEdited: boolean }
>): Pick<TextSlotIdentity, "slotId" | "fieldPath"> {
  if (isEdited) {
    return { slotId: "liveEdit.value", fieldPath: ["liveEdit", "value"] };
  }
  return {
    slotId: `${snapshot ? "snapshot" : "source"}.cells.${rowIndex}.${columnIndex}`,
    fieldPath: ["table", "rows", rowIndex, "cells", columnIndex],
  };
}

/** Copies carry pre-edit cell values into the published frame. */
export function SnapshotCell({
  input,
  frame,
  accent,
  rowIndex,
  columnIndex,
  snapshot,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const location = { rowIndex, columnIndex, snapshot };
  const scene = getSnapshotCellFromFrame({ input, frame, motion, ...location });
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
  const cellBox: TextFitContainer = {
    left: scene.x,
    top: scene.y,
    width: scene.width,
    height: 72,
    radius: 0,
    stroke: strokeWidth / 2,
  };
  const identity = _getCellIdentity({ ...location, isEdited: scene.isEdited });
  return (
    <g opacity={snapshot ? scene.copyOpacity : 1}>
      <SnapshotCellFrame {...{ scene, snapshot, cellBox, accent }} />
      <SnapshotCellText {...{ scene, frame, snapshot, cellBox, ...identity }} />
    </g>
  );
}
