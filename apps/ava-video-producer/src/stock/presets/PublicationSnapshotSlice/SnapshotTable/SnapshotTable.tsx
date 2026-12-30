import { SnapshotCell } from "./SnapshotCell";
import { SnapshotCellOutline } from "./SnapshotCellOutline";
import { SnapshotColumnNames } from "./SnapshotColumnNames";
import type { Input } from "../PublicationSnapshotSlice.schema";
import type { SnapshotType } from "./useSnapshotType";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  frame: number;
  accent: string;
  /** Whether it is the published copy, or else the source. */
  snapshot: boolean;
  type: Record<"values" | "names", SnapshotType>;
};

/**
 * The source table, or the rows of its published copy that arrived so far.
 * The outlines of the choice lie over every cell, so that no neighbor covers
 * them.
 */
export function SnapshotTable({
  input,
  frame,
  accent,
  snapshot,
  type: { values, names },
}: Readonly<Props>): ReactNode {
  const { rows, columns } = input.table;
  const places = rows.flatMap((row, rowIndex) => {
    return columns.map((column, columnIndex) => {
      const key = JSON.stringify([row.id, column.id]);
      return { key, place: { input, frame, rowIndex, columnIndex, snapshot } };
    });
  });
  return (
    <>
      {places.map(({ key, place }) => {
        return <SnapshotCell key={key} {...place} type={values} />;
      })}
      {places.map(({ key, place }) => {
        return <SnapshotCellOutline key={key} {...place} accent={accent} />;
      })}
      <SnapshotColumnNames {...{ input, snapshot }} type={names} />
    </>
  );
}
