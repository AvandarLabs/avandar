import { CueFadeIn } from "../../../primitives/CueFadeIn/CueFadeIn";
import { SUPPRESSION_CUES } from "../suppressionCues.constants";
import { PublicCard } from "./PublicCard";
import { PublicSign } from "./PublicSign";
import { ReleasedCounts } from "./ReleasedCounts";
import type { PublicCell } from "../makePublicCellsFromInput";
import type { Input } from "../MinimumCountMapSuppression.schema";
import type { ReactNode } from "react";

type Props = {
  /** Cleaned cells. This side never receives the input itself. */
  cells: readonly PublicCell[];
  labels: Input["labels"];
  frame: number;
  accent: string;
  id: string;
};

/** What is released: a count, or a sign for every cell without one. */
export function PublicMap({
  cells,
  labels,
  frame,
  accent,
  id,
}: Readonly<Props>): ReactNode {
  return frame < SUPPRESSION_CUES.release ? null : (
    <g data-public-map="safe">
      <CueFadeIn
        frame={frame}
        cue={SUPPRESSION_CUES.release}
        last={SUPPRESSION_CUES.cellsStand}
        step="reveal"
      >
        {cells.map((cell) => {
          return <PublicCard key={cell.id} cell={cell} accent={accent} />;
        })}
      </CueFadeIn>
      <ReleasedCounts {...{ cells, frame, id }} />
      {cells.map((cell) => {
        return <PublicSign key={cell.id} cell={cell} labels={labels} />;
      })}
    </g>
  );
}
