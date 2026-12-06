import type { getSnapshotCellFromFrame } from "../getSnapshotCellFromFrame";
/** Inputs shared by the SnapshotCell visuals. */
export type CellFrameProps = Readonly<{
  scene: ReturnType<typeof getSnapshotCellFromFrame>;
  snapshot: boolean;
  strokeWidth: number;
  accent: string;
}>;
