import type { SteadyRect } from "../../../primitives/SteadyShape/SteadyRect";
import type { SnapshotCellState } from "../getSnapshotCellFromFrame";
import type { ComponentProps } from "react";

/** What every outline of a cell is drawn from. */
export type OutlineProps = {
  cell: SnapshotCellState;
  color: string;
  frame: number;
  /** Whether it is the published copy of the cell. */
  snapshot: boolean;
};

/** The box of a cell, without a fill, as every outline draws it. */
export function getSnapshotOutlineBox({
  left,
  top,
  width,
  height,
}: Readonly<SnapshotCellState>): ComponentProps<typeof SteadyRect> {
  return { x: left, y: top, width, height, fill: "none" };
}
