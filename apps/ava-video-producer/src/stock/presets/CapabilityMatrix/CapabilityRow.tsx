import { propEq } from "@avandar/utils";
import { FitText } from "../../primitives/FitText/FitText";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CapabilityCell } from "./CapabilityCell";
import type { Input } from "./CapabilityMatrix.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  row: Input["capabilities"][number];
  index: number;
  frame: number;
};
/** Frames the scanning rule takes to pass one row, which staggers the rows. */
const ROW_SCAN_FRAMES = 12;
/** All alternatives in one row resolve together on matching baselines. */
export function CapabilityRow({
  input,
  row,
  index,
  frame,
}: Readonly<Props>): ReactNode {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const y = 176 + index * 66;
  const columnWidth = 606 / input.options.length;
  const label = {
    text: row.label,
    x: 70,
    y: y + 19,
    width: 216,
    fontSize: 16 as const,
    maxLines: 3,
  };
  return (
    <g
      data-capability={row.id}
      opacity={motion.reveal(frame, 36 + index * motion.scale(ROW_SCAN_FRAMES))}
    >
      <g aria-label={row.label}>
        <FitText
          {...label}
          fit={{
            slotId: `capabilities.${row.id}.label`,
            fieldPath: ["capabilities", index, "label"],
            bounds: { x: 54.5, y: y + 0.5, width: 247, height: 65 },
          }}
          breakLongWords
          normalizeWhitespace
        />
      </g>
      {_renderCells({ input, row, index, y, columnWidth })}
    </g>
  );
}

type CellRowOptions = Omit<Props, "frame"> & { y: number; columnWidth: number };

function _renderCells({
  input,
  row,
  index,
  y,
  columnWidth,
}: Readonly<CellRowOptions>): ReactNode {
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
