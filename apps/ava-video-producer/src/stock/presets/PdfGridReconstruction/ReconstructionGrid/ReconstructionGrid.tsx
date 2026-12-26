import { getRowY, HEAD, ROW_HEIGHT } from "../gridLayoutHelpers";
import { getRowCue, HEAD_CUE } from "../gridScheduleHelpers";
import { HeadCells } from "./HeadCells";
import { RowAnswer } from "./RowAnswer";
import { RowCells } from "./RowCells";
import type { Input } from "../PdfGridReconstruction.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  frame: number;
  accent: string;
  /** The words on the page, or the table that is read from them. */
  region: "source" | "result";
};

/**
 * The page's words, all there from the start, or the table, whose head and
 * rows each appear in their own place on their own cue.
 */
export function ReconstructionGrid({
  region,
  ...props
}: Readonly<Props>): ReactNode {
  const { input, frame, accent } = props;
  const answer = { region, frame, accent };
  const isThere = (cue: number): boolean => {
    return region === "source" || frame >= cue;
  };
  return (
    <g data-grid-region={region}>
      {isThere(HEAD_CUE) ? (
        <>
          <RowAnswer {...{ ...answer, ...HEAD }} row="head" cue={HEAD_CUE} />
          <HeadCells {...{ input, region }} />
        </>
      ) : undefined}
      {input.grid.rows.map((_, rowIndex) => {
        const cue = getRowCue(rowIndex);
        return isThere(cue) ? (
          // prettier-ignore
          // Rows never change places, and two of them may hold the same words.
          // react-doctor-disable-next-line no-array-index-as-key
          <g key={rowIndex}>
            <RowAnswer
              {...{ ...answer, cue }}
              row={rowIndex}
              y={getRowY(rowIndex)}
              height={ROW_HEIGHT}
            />
            <RowCells {...{ input, region, rowIndex, accent }} />
          </g>
        ) : undefined;
      })}
    </g>
  );
}
