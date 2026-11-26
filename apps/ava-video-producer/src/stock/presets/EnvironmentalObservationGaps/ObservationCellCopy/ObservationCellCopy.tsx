import { ObservationCheckedLabel } from "../ObservationCheckedLabel";
import type { ReactNode } from "react";

type Props = {
  cellIndex: number;
};

/** Displays the checked cell label and literal observed or missing value. */
export function ObservationCellCopy({ cellIndex }: Readonly<Props>): ReactNode {
  return (
    <>
      <ObservationCheckedLabel slotId={`cells.${cellIndex}.label`} />
      <ObservationCheckedLabel slotId={`cells.${cellIndex}.value`} />
    </>
  );
}
