import { propEq } from "@avandar/utils";
import { CapabilityCell } from "./CapabilityCell";
import type { Input } from "./CapabilityMatrix.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  row: Input["capabilities"][number];
  index: number;
  y: number;
  columnWidth: number;
};

/** Paints CapabilityRow's cells in the authored option order. */
export function CapabilityRowCells({
  input,
  row,
  index,
  y,
  columnWidth,
}: Readonly<Props>): ReactNode {
  return input.options.map((option, optionIndex) => {
    const cellIndex = row.cells.findIndex(propEq("optionId", option.id));
    const cell = row.cells[cellIndex];
    return (
      <CapabilityCell
        key={option.id}
        cell={cell}
        rowId={row.id}
        fieldPath={["capabilities", index, "cells", cellIndex, "note"]}
        label={input.stateLabels[cell.state]}
        x={302 + columnWidth * optionIndex}
        y={y}
        width={columnWidth}
        showNotes={input.showNotes}
      />
    );
  });
}
