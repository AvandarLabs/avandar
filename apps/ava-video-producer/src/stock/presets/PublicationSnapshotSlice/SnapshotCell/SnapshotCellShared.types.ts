import type { TextFitContainer } from "../../../textFit/textFit.types";
import type { getSnapshotCellFromFrame } from "../getSnapshotCellFromFrame";
/** Inputs shared by the SnapshotCell visuals. */
export type CellFrameProps = Readonly<{
  scene: ReturnType<typeof getSnapshotCellFromFrame>;
  snapshot: boolean;
  cellBox: TextFitContainer;
  accent: string;
}>;
