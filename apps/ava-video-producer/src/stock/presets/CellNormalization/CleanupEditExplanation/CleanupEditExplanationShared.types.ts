import type { Input } from "../CellNormalization.schema";
import type { RowTextPlacement } from "../CellNormalizationShared/CellNormalizationShared.types";
/** Inputs shared by the CleanupEditExplanation visuals. */
export type Props = {
  row: Input["rows"][number];
  input: Input;
  frame: number;
  rowText: RowTextPlacement;
};
