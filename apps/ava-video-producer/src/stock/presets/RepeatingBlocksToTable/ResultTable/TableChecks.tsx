import { getCueProgress } from "../../../primitives/CueFadeIn/getCueProgress/getCueProgress";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { EXTRACTION_CUES } from "../extractionCueHelpers";
import { ColumnChecks } from "./ColumnChecks";
import { RowChecks } from "./RowChecks";
import type { TableLayout } from "../layout/layout.types";
import type { Input } from "../RepeatingBlocksToTable.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  frame: number;
  layout: TableLayout;
  accent: string;
};

/**
 * The one check of the filled table. First a line runs down each column, then
 * one along each row. Both stay.
 */
export function TableChecks({ frame, ...props }: Readonly<Props>): ReactNode {
  const { drawOn } = GraphicThemeHooks.useGraphicMotion();
  const { columns, rowNames, rest } = EXTRACTION_CUES;
  const getProgress = ({ cue, end }: { cue: number; end: number }): number => {
    return getCueProgress({
      ...{ frame, cue },
      frames: drawOn.duration,
      last: end - 1,
      easing: drawOn.easing,
    });
  };
  return (
    <>
      {frame < columns ? undefined : (
        <ColumnChecks
          {...props}
          progress={getProgress({ cue: columns, end: rowNames })}
        />
      )}
      {frame < rowNames ? undefined : (
        <RowChecks
          {...props}
          progress={getProgress({ cue: rowNames, end: rest })}
        />
      )}
    </>
  );
}
