import { useFigureType } from "../../primitives/RoomyLabel/useFigureType";
import { useRoomyType } from "../../primitives/RoomyLabel/useRoomyType";
import { CATCHMENT_CUES } from "./catchmentCues.constants";
import { CatchmentTotal } from "./CatchmentTotal";
import type { Input } from "./CatchmentUnionGaps.schema";
import type { Home } from "./getHomesFromInput";
import type { ReactNode } from "react";

type Props = {
  homes: readonly Home[];
  frame: number;
  accent: string;
  input: Input;
};

const WORDS = { width: 284, maxLines: 3, y: 493, bottom: 526 };
const FIGURE = { width: 42, maxLines: 1, y: 548, bottom: 556 };
/** The least room there is for a unit beside its figure. */
const UNIT = { width: 228, maxLines: 4, y: 548, bottom: 594 };

function _getSum(homes: readonly Home[]): number {
  return homes.reduce((sum, { amount }) => {
    return sum + amount;
  }, 0);
}

/** The three totals from left to right, and when their words come. */
function _getColumns(homes: readonly Home[]) {
  const { covered: coveredCue, outside, totals } = CATCHMENT_CUES;
  const total = _getSum(homes);
  const covered = _getSum(
    homes.filter(({ areaIndexes }) => {
      return areaIndexes.length > 0;
    }),
  );
  return [
    { field: "covered", cue: coveredCue, count: covered, x: 40 },
    { field: "uncovered", cue: outside, count: total - covered, x: 350 },
    { field: "total", cue: totals, count: total, x: 660 },
  ] as const;
}

/**
 * The words for each mark come with the mark. Later all counts come at once:
 * inside, outside and in total.
 */
export function CatchmentTotals({
  homes,
  frame,
  accent,
  input: { copy, measure, gapEmphasis },
}: Readonly<Props>): ReactNode {
  const columns = _getColumns(homes);
  const [covered, , total] = columns;
  const words = columns.map(({ field }) => {
    return { ...WORDS, text: copy[field] };
  });
  const figures = columns.map(({ count }) => {
    return { ...FIGURE, text: String(count) };
  });
  const unit = { ...UNIT, text: copy[measure] };
  const types = {
    words: useRoomyType({ step: "3xs", rooms: words }),
    figure: useFigureType(figures),
    unit: useRoomyType({ step: "3xs", rooms: [unit] }),
  };
  const isCounted = frame >= CATCHMENT_CUES.totals;
  return (
    <g
      data-covered={isCounted ? covered.count : undefined}
      data-denominator={isCounted ? total.count : undefined}
    >
      {columns.map(({ field, cue, x }, index) => {
        return frame < cue ? undefined : (
          <CatchmentTotal
            key={field}
            {...{ field, measure, x, accent, types, isCounted }}
            rooms={{ words: words[index], figure: figures[index], unit }}
            isHatched={gapEmphasis === "hatch"}
          />
        );
      })}
    </g>
  );
}
