import { SnapshotCheckedText } from "../SnapshotCheckedText";
import { SnapshotHeading } from "./SnapshotHeading";
import type { Input } from "../PublicationSnapshotSlice.schema";
import type { ReactNode } from "react";

type Props = { input: Input; frame: number; index: number };
/**
 * Source and reordered snapshot headings identify values throughout copying.
 */
export function SnapshotColumnHeading({
  input,
  frame,
  index,
}: Readonly<Props>): ReactNode {
  const column = input.table.columns[index],
    selectedIndex = input.selection.columnIds.indexOf(column.id);
  return (
    <g>
      {input.showExcludedCells || selectedIndex >= 0 ? (
        <g>
          <SnapshotCheckedText slotId={`source.columns.${index}.label`} />
        </g>
      ) : undefined}
      {selectedIndex >= 0 ? (
        <SnapshotHeading
          slotId={`snapshot.columns.${selectedIndex}.label`}
          frame={frame}
        />
      ) : undefined}
    </g>
  );
}
