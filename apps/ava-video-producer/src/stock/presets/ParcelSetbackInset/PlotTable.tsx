import { PlotRow } from "./PlotRow";
import { SETBACK_CUES } from "./setbackCues.constants";
import { TableHeads } from "./TableHeads";
import type { Plot } from "./getPlotsFromInput";
import type { Input } from "./ParcelSetbackInset.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  plots: readonly Plot[];
  frame: number;
  accent: string;
};

/** One row for each plot: its own size, and what is left once it is known. */
export function PlotTable({
  input: { copy, showDimensions },
  plots,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  return (
    <g>
      <TableHeads copy={copy} />
      {plots.map((plot, index) => {
        return (
          <PlotRow
            key={plot.id}
            {...{ plot, index, accent }}
            emptyWords={copy.empty}
            hasSizes={showDimensions && frame >= SETBACK_CUES.plots}
            isAnswered={
              frame >= SETBACK_CUES.rest + index * SETBACK_CUES.restStep
            }
          />
        );
      })}
    </g>
  );
}
