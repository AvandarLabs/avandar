import { LabelInRoom } from "../../../primitives/LabelInRoom/LabelInRoom";
import { getSnapshotColumn } from "../snapshotLayoutHelpers";
import { usePublishedSnapshotBox } from "../usePublishedSnapshotBox";
import { SNAPSHOT_CELL_INSET, SNAPSHOT_MOST_LINES } from "./useSnapshotType";
import type { Input } from "../PublicationSnapshotSlice.schema";
import type { SnapshotType } from "./useSnapshotType";
import type { ReactNode } from "react";

type Props = { input: Input; snapshot: boolean; type: SnapshotType };

/** The names over the columns of the source, or over those of the copy. */
export function SnapshotColumnNames({
  input,
  snapshot,
  type: { type, baseline, bottom },
}: Readonly<Props>): ReactNode {
  const { table, selection, showExcludedCells } = input;
  const card = usePublishedSnapshotBox(input);
  return table.columns.map(({ id, label }, columnIndex) => {
    const selectedIndex = selection.columnIds.indexOf(id);
    const isVisible = selectedIndex >= 0 || (!snapshot && showExcludedCells);
    const { left, width } = getSnapshotColumn({
      side: snapshot ? "result" : "source",
      index: snapshot ? selectedIndex : columnIndex,
      numColumns: snapshot ? selection.columnIds.length : table.columns.length,
    });
    return isVisible ? (
      <LabelInRoom
        key={id}
        text={label}
        x={left + SNAPSHOT_CELL_INSET}
        y={baseline}
        width={width - 2 * SNAPSHOT_CELL_INSET}
        bottom={bottom}
        fontSize={type.fontSize}
        maxLines={SNAPSHOT_MOST_LINES}
        fit={{
          slotId: `${snapshot ? "snapshot" : "source"}.columns.${columnIndex}.label`,
          fieldPath: ["table", "columns", columnIndex, "label"],
          container: snapshot ? card : undefined,
        }}
      />
    ) : undefined;
  });
}
