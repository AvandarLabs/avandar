import { useCardInk } from "../../../primitives/RoomyLabel/useCardInk";
import { SteadyRect } from "../../../primitives/SteadyShape/SteadyRect";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import {
  CELL_PADDING,
  getColumnWidth,
  getRowY,
  GRID_X,
  ROW_HEIGHT,
  type Box,
} from "../gridLayout.constants";
import { GridLiteralCell } from "../GridLiteralCell";
import type { Input } from "../PdfGridReconstruction.schema";
import type { ReactNode } from "react";

/** From the top of a cell to its first baseline. */
const BASELINE = 19;

type Props = {
  input: Input;
  region: "source" | "result";
  rowIndex: number;
  accent: string;
};

/** A box without the inner half of its outline. */
function _getInside({ x, y, width, height }: Readonly<Box>): Box {
  return { x: x + 0.5, y: y + 0.5, width: width - 1, height: height - 1 };
}

/** The values of one row as they are written. Only the table has cells. */
export function RowCells({
  input,
  region,
  rowIndex,
  accent,
}: Readonly<Props>): ReactNode {
  const strokeWidth = useCappedStroke("hairline");
  const cardInk = useCardInk(region === "source" ? "surface" : undefined);
  const width = getColumnWidth(input);
  const y = getRowY(rowIndex);
  return input.grid.rows[rowIndex].map((value, columnIndex) => {
    const x = GRID_X[region] + columnIndex * width;
    const id = `${rowIndex}:${columnIndex}`;
    return (
      <g
        key={id}
        data-source-cell={region === "source" ? id : undefined}
        data-cell-column={columnIndex}
      >
        {region === "result" ? (
          <SteadyRect
            data-result-cell={id}
            {...{ x, y, width, strokeWidth }}
            height={ROW_HEIGHT}
            fill="none"
            stroke={accent}
          />
        ) : undefined}
        <GridLiteralCell
          cell={{
            slotPrefix: `grid.${region}.rows.${rowIndex}.cells.${columnIndex}`,
            fieldPath: ["grid", "rows", rowIndex, columnIndex],
            bounds: _getInside({ x, y, width, height: ROW_HEIGHT }),
          }}
          value={value}
          color={cardInk}
          wrapWidth={width - 2 * CELL_PADDING}
          x={x + CELL_PADDING}
          y={y + BASELINE}
        />
      </g>
    );
  });
}
