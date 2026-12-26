import { SteadyRect } from "../../../primitives/SteadyShape/SteadyRect";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getSnapshotCellFromFrame } from "../getSnapshotCellFromFrame";
import { usePublishedSnapshotBox } from "../usePublishedSnapshotBox";
import { useSnapshotStroke } from "../useSnapshotStroke";
import { SnapshotCellText } from "./SnapshotCellText";
import type { TextFitHint } from "../../../textFit/textFit.types";
import type { Input } from "../PublicationSnapshotSlice.schema";
import type { SnapshotType } from "./useSnapshotType";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  frame: number;
  rowIndex: number;
  columnIndex: number;
  /** Whether it is the published copy of the cell. */
  snapshot: boolean;
  type: SnapshotType;
};

/** The authored field a cell shows. */
function _getFit({
  rowIndex,
  columnIndex,
  snapshot,
  isEdited,
}: Readonly<
  Pick<Props, "rowIndex" | "columnIndex" | "snapshot"> & { isEdited: boolean }
>): Pick<TextFitHint, "slotId" | "fieldPath"> {
  return isEdited
    ? { slotId: "liveEdit.value", fieldPath: ["liveEdit", "value"] }
    : {
        slotId: `${snapshot ? "snapshot" : "source"}.cells.${rowIndex}.${columnIndex}`,
        fieldPath: ["table", "rows", rowIndex, "cells", columnIndex],
      };
}

/** One value of the source table, or its published copy once it arrived. */
export function SnapshotCell({
  input,
  frame,
  type,
  ...place
}: Readonly<Props>): ReactNode {
  const { color } = GraphicThemeHooks.useGraphicTokens();
  const strokeWidth = useSnapshotStroke("hairline");
  const card = usePublishedSnapshotBox(input);
  const cell = getSnapshotCellFromFrame({ input, frame, ...place });
  if (!cell.isVisible) {
    return undefined;
  }
  const { snapshot } = place;
  const { left, top, width, height } = cell;
  const identity = `${cell.rowId}:${cell.columnId}`;
  return (
    <g>
      <SteadyRect
        data-snapshot-cell={snapshot ? identity : undefined}
        data-live-cell={snapshot ? undefined : identity}
        data-value={cell.value}
        data-row-id={cell.rowId}
        data-column-id={cell.columnId}
        x={left}
        y={top}
        width={width}
        height={height}
        fill={color.surface}
        stroke={color.line}
        strokeWidth={strokeWidth}
      />
      <SnapshotCellText
        {...{ cell, type }}
        fit={_getFit({ ...place, isEdited: cell.isEdited })}
        box={{ left, top, width, height, radius: 0, stroke: strokeWidth / 2 }}
        card={snapshot ? card : undefined}
      />
    </g>
  );
}
