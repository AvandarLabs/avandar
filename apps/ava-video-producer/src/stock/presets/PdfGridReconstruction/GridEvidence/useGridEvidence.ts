import { Motion } from "../../../../motion";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import {
  getColumnWidth,
  getRowY,
  GRID_WIDTH,
  HEAD,
} from "../gridLayoutHelpers";
import {
  getStepBack,
  getTraceProgress,
  type Division,
} from "../gridScheduleHelpers";
import type { Input } from "../PdfGridReconstruction.schema";

/** What every kind of evidence is drawn from. */
export type EvidenceProps = {
  input: Input;
  frame: number;
  accent: string;
};

type UseGridEvidenceResult = {
  numColumns: number;
  numRows: number;
  columnWidth: number;
  width: number;
  height: number;
  /** How strong the traced lines are, less so beside the finished table. */
  strength: number;
  getProgress: (
    division: Readonly<{
      division: Division;
      index: number;
      numDivisions: number;
    }>,
  ) => number;
};

/** The size of the grid on the page and how far it is traced on a frame. */
export function useGridEvidence({
  input,
  frame,
}: Pick<EvidenceProps, "input" | "frame">): UseGridEvidenceResult {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const { atomic } = GraphicThemeHooks.useGraphicTheme();
  const numRows = input.grid.rows.length;
  return {
    numColumns: input.grid.columnLabels.length,
    numRows,
    columnWidth: getColumnWidth(input),
    width: GRID_WIDTH,
    height: getRowY(numRows) - HEAD.y,
    strength: Motion.mix({
      t: getStepBack({ frame, motion }),
      from: 1,
      to: atomic.opacity["60"],
    }),
    getProgress: (division) => {
      return getTraceProgress({ ...division, frame, motion });
    },
  };
}
