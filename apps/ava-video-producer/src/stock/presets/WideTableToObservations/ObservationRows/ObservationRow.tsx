import { CueFadeIn } from "../../../primitives/CueFadeIn/CueFadeIn";
import { getRowRoom } from "../getRowRoom";
import { PairMark } from "../PairMark";
import { TableCard } from "../TableCard";
import { RowWords } from "./RowWords";
import type { MeasuredCell } from "../measuredCellHelpers";
import type { ObservationLayout } from "../observationLayout/observationLayout.types";
import type { Input } from "../WideTableToObservations.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  frame: number;
  cell: MeasuredCell;
  layout: ObservationLayout;
  accent: string;
};

/**
 * One measurement as a row of its own. It appears whole and in its place in
 * the turn of its cell, and is lit up for as long as the cell is.
 */
export function ObservationRow({
  input,
  frame,
  cell,
  layout,
  accent,
}: Readonly<Props>): ReactNode {
  const { key, subjectIndex, measureIndex, value, turn, rowIndex } = cell;
  const { id: subjectId } = input.subjects[subjectIndex];
  const { id: measureId } = input.measures[measureIndex];
  const room = getRowRoom({ layout, rowIndex });
  const isMarked = input.showSourceGuides && frame < turn.last + 1;
  return (
    <CueFadeIn
      data-row={key}
      frame={frame}
      cue={turn.from}
      last={turn.last}
      step="entrance"
    >
      <TableCard
        data-observation={`${subjectId}:${measureId}`}
        data-missing={value === undefined ? "true" : undefined}
        data-subject-id={subjectId}
        data-measure-id={measureId}
        data-source-value={String(value ?? "missing")}
        room={room}
        tone="surface"
        accent={accent}
      />
      {isMarked ? (
        <PairMark data-row-mark={key} isFramed {...{ room, accent }} />
      ) : undefined}
      <RowWords {...{ input, cell, layout, accent, room }} />
    </CueFadeIn>
  );
}
