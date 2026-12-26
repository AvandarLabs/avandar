import { getRowY, GRID_X, HEAD } from "../gridLayout.constants";
import { useGridEvidence, type EvidenceProps } from "./useGridEvidence";
import { WhitespaceLane } from "./WhitespaceLane";
import type { ReactNode } from "react";

/** Half of the width of a lane, which the words on both sides leave free. */
const REACH = 5;

/** The free lanes between columns and rows. No line stands in them. */
export function WhitespaceGridEvidence(
  props: Readonly<EvidenceProps>,
): ReactNode {
  const { numColumns, numRows, columnWidth, width, height, ...trace } =
    useGridEvidence(props);
  return (
    <>
      {Array.from({ length: numColumns - 1 }, (_, index) => {
        const x = GRID_X.source + (index + 1) * columnWidth - REACH;
        return (
          <g key={`v${index}`} data-whitespace-corridor={`v${index}`}>
            <WhitespaceLane
              {...{ ...trace, index }}
              division="columns"
              numDivisions={numColumns - 1}
              box={{ x, y: HEAD.y, width: 2 * REACH, height }}
            />
          </g>
        );
      })}
      {Array.from({ length: numRows }, (_, index) => {
        const y = getRowY(index) - REACH;
        return (
          <g key={`h${index}`} data-whitespace-corridor={`h${index}`}>
            <WhitespaceLane
              {...{ ...trace, index }}
              division="rows"
              numDivisions={numRows}
              box={{ x: GRID_X.source, y, width, height: 2 * REACH }}
            />
          </g>
        );
      })}
    </>
  );
}
