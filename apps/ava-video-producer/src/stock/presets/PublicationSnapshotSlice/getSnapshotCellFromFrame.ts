import { getSnapshotRowSpan } from "./getSnapshotRowSpan";
import { SNAPSHOT_CUES } from "./snapshotCues.constants";
import {
  getSnapshotColumn,
  getSnapshotRowHeight,
  SNAPSHOT_TOP,
} from "./snapshotLayoutHelpers";
import type { Input } from "./PublicationSnapshotSlice.schema";

type Options = {
  input: Input;
  frame: number;
  /** Its row and column in the source table. */
  rowIndex: number;
  columnIndex: number;
  /** Whether it is the published copy of the cell. */
  snapshot: boolean;
};

/** One cell of the source table or of the published copy, on one frame. */
export type SnapshotCellState = {
  rowId: string;
  columnId: string;
  isSelected: boolean;
  /** The cell the author edits after the publication. */
  isEditTarget: boolean;
  isEdited: boolean;
  /** Whether it can be seen at all. */
  isVisible: boolean;
  /** Whether its row is on its way to the copy. */
  isActive: boolean;
  value: string;
  left: number;
  top: number;
  width: number;
  height: number;
};

/**
 * Where a cell stands and what it says. A copy is there from the frame its
 * row arrives on, in its own place in the order of the choice, and keeps the
 * value the source had then.
 */
export function getSnapshotCellFromFrame({
  input: { table, selection, liveEdit, showExcludedCells },
  input,
  frame,
  rowIndex,
  columnIndex,
  snapshot,
}: Readonly<Options>): SnapshotCellState {
  const row = table.rows[rowIndex];
  const column = table.columns[columnIndex];
  const selectedRow = selection.rowIds.indexOf(row.id);
  const selectedColumn = selection.columnIds.indexOf(column.id);
  const isSelected = selectedRow >= 0 && selectedColumn >= 0;
  const { from, contact } = getSnapshotRowSpan({
    index: selectedRow,
    numRows: selection.rowIds.length,
  });
  const isTarget = row.id === liveEdit.rowId && column.id === liveEdit.columnId;
  const isEditTarget = !snapshot && isTarget;
  const isEdited = isEditTarget && frame >= SNAPSHOT_CUES.edit;
  const height = getSnapshotRowHeight(input);
  return {
    rowId: row.id,
    columnId: column.id,
    isSelected,
    isEditTarget,
    isEdited,
    isVisible: snapshot
      ? isSelected && frame >= contact
      : isSelected || showExcludedCells,
    isActive: isSelected && frame >= from && frame <= contact,
    value: isEdited ? liveEdit.value : row.cells[columnIndex],
    ...getSnapshotColumn({
      side: snapshot ? "result" : "source",
      index: snapshot ? selectedColumn : columnIndex,
      numColumns: snapshot ? selection.columnIds.length : table.columns.length,
    }),
    top: SNAPSHOT_TOP + (snapshot ? selectedRow : rowIndex) * height,
    height,
  };
}
