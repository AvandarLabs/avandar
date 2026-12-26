import { CueFadeIn } from "../../../primitives/CueFadeIn/CueFadeIn";
import { OBSERVATION_CUES } from "../observationCues";
import { PairMark } from "../PairMark";
import { getWideRooms } from "../wideRoomHelpers";
import type { MeasuredCell } from "../measuredCellHelpers";
import type { ObservationLayout } from "../observationLayout/observationLayout.types";
import type { ReactNode } from "react";

type Props = {
  frame: number;
  cell: MeasuredCell;
  layout: ObservationLayout;
  accent: string;
};

/**
 * The light on a cell in its turn, with a tint on its subject and its
 * measure. The first cell is lit up ahead of its turn, over the empty result.
 */
export function SourceMark({
  frame,
  cell,
  layout,
  accent,
}: Readonly<Props>): ReactNode {
  const { key, subjectIndex, measureIndex, turn } = cell;
  const { mark, ready, rows } = OBSERVATION_CUES;
  const isFirst = turn.from === rows;
  const rooms = getWideRooms({ layout, cell });
  return frame >= turn.last + 1 ? null : (
    <CueFadeIn
      data-pair-mark={key}
      frame={frame}
      cue={isFirst ? mark : turn.from}
      last={isFirst ? ready : turn.last}
      step="entrance"
    >
      <PairMark
        data-name-mark={String(subjectIndex)}
        room={rooms.name}
        isFramed={false}
        accent={accent}
      />
      <PairMark
        data-head-mark={String(measureIndex)}
        room={rooms.head}
        isFramed={false}
        accent={accent}
      />
      <PairMark
        data-cell-mark={key}
        room={rooms.cell}
        isFramed
        accent={accent}
      />
    </CueFadeIn>
  );
}
