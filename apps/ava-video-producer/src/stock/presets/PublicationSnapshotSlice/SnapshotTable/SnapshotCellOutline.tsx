import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getSnapshotCellFromFrame } from "../getSnapshotCellFromFrame";
import { SnapshotChoiceOutline } from "./SnapshotChoiceOutline";
import { SnapshotEditOutline } from "./SnapshotEditOutline";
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

/** What marks a cell as chosen, and later as the one that was edited. */
export function SnapshotCellOutline({
  input,
  frame,
  accent,
  ...place
}: Readonly<Props>): ReactNode {
  const { highlight } = GraphicThemeHooks.useGraphicTokens().color;
  const cell = getSnapshotCellFromFrame({ input, frame, ...place });
  if (!cell.isSelected || !cell.isVisible) {
    return undefined;
  }
  const { rowIndex, columnIndex, snapshot } = place;
  const { rowId, columnId } = input.liveEdit;
  const isPair = cell.rowId === rowId && cell.columnId === columnId;
  const outline = { cell, frame, snapshot };
  return (
    <>
      <SnapshotChoiceOutline
        {...outline}
        color={accent}
        order={rowIndex + columnIndex}
      />
      {isPair ? <SnapshotEditOutline {...outline} color={highlight} /> : null}
    </>
  );
}
