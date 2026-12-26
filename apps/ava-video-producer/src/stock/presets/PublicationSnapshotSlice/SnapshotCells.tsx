import { SnapshotCell } from "./SnapshotCell/SnapshotCell";
import type { Props as PublicationProps } from "./PublicationSnapshotSlice";
import type { ReactNode } from "react";

type Props = Pick<PublicationProps, "input" | "frame" | "accent">;

/** Paints the live table, followed by the copied cells. */
export function SnapshotCells({
  input,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  return [false, true].flatMap((snapshot) => {
    return input.table.rows.flatMap((_row, rowIndex) => {
      return input.table.columns.map((_column, columnIndex) => {
        return (
          <SnapshotCell
            key={`${snapshot}:${rowIndex}:${columnIndex}`}
            {...{ input, frame, accent, rowIndex, columnIndex, snapshot }}
          />
        );
      });
    });
  });
}
