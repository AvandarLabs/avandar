import { getRowY, GRID_X, HEAD, ROW_HEIGHT } from "../gridLayout.constants";
import { EvidenceLine } from "./EvidenceLine";
import { useGridEvidence, type EvidenceProps } from "./useGridEvidence";
import type { ReactNode } from "react";

/** From the edge of a cell to its corner marks, and how long they are. */
const INSET = 3;
const ARM = 10;

/** The arms at the corners of a cell, each drawn away from its corner. */
function _getArms({
  left,
  top,
  right,
  bottom,
}: Readonly<{ left: number; top: number; right: number; bottom: number }>) {
  return [
    { x: left, y: top, toX: 1, toY: 1 },
    { x: right, y: top, toX: -1, toY: 1 },
    { x: left, y: bottom, toX: 1, toY: -1 },
    { x: right, y: bottom, toX: -1, toY: -1 },
  ];
}

/** Marks at the corners of every tagged cell, without lines between them. */
export function TaggedGridEvidence(props: Readonly<EvidenceProps>): ReactNode {
  const { accent } = props;
  const grid = useGridEvidence(props);
  const { numColumns, numRows, columnWidth, strength, getProgress } = grid;
  return Array.from({ length: (numRows + 1) * numColumns }, (_, index) => {
    const row = Math.floor(index / numColumns);
    const column = index % numColumns;
    const [x, y] = [
      GRID_X.source + column * columnWidth,
      row === 0 ? HEAD.y : getRowY(row - 1),
    ];
    const corners = _getArms({
      left: x + INSET,
      top: y + INSET,
      right: x + columnWidth - INSET,
      bottom: y + (row === 0 ? HEAD.height : ROW_HEIGHT) - INSET,
    });
    const steps = [
      { division: "columns", index: column, numDivisions: numColumns },
      { division: "rows", index: row, numDivisions: numRows + 1 },
    ] as const;
    return (
      <g key={index} data-tagged-outline={`${row}:${column}`}>
        {corners.flatMap(({ toX, toY, ...corner }) => {
          return steps.map((step) => {
            return (
              <EvidenceLine
                key={`${toX}:${toY}:${step.division}`}
                {...{ ...corner, accent, strength }}
                division={step.division}
                length={ARM * (step.division === "columns" ? toY : toX)}
                progress={getProgress(step)}
              />
            );
          });
        })}
      </g>
    );
  });
}
