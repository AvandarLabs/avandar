import { CleanupEditExplanation } from "./CleanupEditExplanation/CleanupEditExplanation";
import { CleanupRetainedValue } from "./CleanupRetainedValue";
import type { Input } from "./CellNormalization.schema";
import type { RowTextPlacement } from "./CellNormalizationShared/CellNormalizationShared.types";
import type { ReactNode } from "react";

type Props = {
  row: Input["rows"][number];
  input: Input;
  frame: number;
  rowText: RowTextPlacement;
};
/** Original values and edit explanations each retain their supplied labels. */
export function CleanupRowCopy({
  row,
  input,
  frame,
  rowText,
}: Readonly<Props>): ReactNode {
  return (
    <g>
      <CleanupRetainedValue
        row={row}
        input={input}
        frame={frame}
        rowText={rowText}
      />
      <CleanupEditExplanation
        row={row}
        input={input}
        frame={frame}
        rowText={rowText}
      />
    </g>
  );
}
