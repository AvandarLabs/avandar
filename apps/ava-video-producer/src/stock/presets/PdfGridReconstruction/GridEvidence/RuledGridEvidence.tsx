import { getRowY, GRID_X, HEAD } from "../gridLayout.constants";
import { EvidenceLine } from "./EvidenceLine";
import { useGridEvidence, type EvidenceProps } from "./useGridEvidence";
import type { ReactNode } from "react";

/** The printed lines between the cells, traced from the first to the last. */
export function RuledGridEvidence(props: Readonly<EvidenceProps>): ReactNode {
  const grid = useGridEvidence(props);
  const { accent } = props;
  const line = { x: GRID_X.source, y: HEAD.y, accent, strength: grid.strength };
  const [numUprights, numLevels] = [grid.numColumns + 1, grid.numRows + 2];
  return (
    <>
      {Array.from({ length: numUprights }, (_, index) => {
        const division = "columns" as const;
        return (
          <g key={`v${index}`} data-ruling-line={`v${index}`}>
            <EvidenceLine
              {...{ ...line, division }}
              x={line.x + index * grid.columnWidth}
              length={grid.height}
              progress={grid.getProgress({
                division,
                index,
                numDivisions: numUprights,
              })}
            />
          </g>
        );
      })}
      {Array.from({ length: numLevels }, (_, index) => {
        const division = "rows" as const;
        return (
          <g key={`h${index}`} data-ruling-line={`h${index}`}>
            <EvidenceLine
              {...{ ...line, division }}
              y={index === 0 ? HEAD.y : getRowY(index - 1)}
              length={grid.width}
              progress={grid.getProgress({
                division,
                index,
                numDivisions: numLevels,
              })}
            />
          </g>
        );
      })}
    </>
  );
}
