import type { BarBox, BarRun, LeaderLane } from "./raceGeometry.types";

/** Two edges closer than this are one edge. */
const TOUCH = 1e-6;

/**
 * Shares the rows out among the bars that cover them. The edges of all rows
 * cut the height into cells, and the bars of a cell get equal parts of it in
 * the order they are listed in. No part jumps when two bars pass each other.
 */
export function getRunsFromBoxes(boxes: readonly BarBox[]): BarRun[] {
  const edges = [
    ...new Set(
      boxes.flatMap(({ top, bottom }) => {
        return [top, bottom];
      }),
    ),
  ].sort((first, second) => {
    return first - second;
  });
  return edges.slice(1).flatMap((bottom, cell) => {
    const top = edges[cell];
    const owners = boxes.flatMap((box, index) => {
      return box.top <= top && box.bottom >= bottom ? [index] : [];
    });
    const share = (bottom - top) / owners.length;
    return owners.map((index, place) => {
      return {
        index,
        cell,
        top: top + share * place,
        bottom: top + share * (place + 1),
      };
    });
  });
}

/** Whether the first run ends where the second one starts. */
export function isRunAbove({
  upper,
  lower,
}: Readonly<{ upper: BarRun; lower: BarRun }>): boolean {
  return Math.abs(lower.top - upper.bottom) < TOUCH;
}

/** One bar's runs, with those that touch joined into one. */
export function getJoinedRuns({
  runs,
  index,
}: Readonly<{ runs: readonly BarRun[]; index: number }>): BarRun[] {
  return runs
    .filter((run) => {
      return run.index === index;
    })
    .reduce<BarRun[]>((joined, run) => {
      const last = joined.at(-1);
      return last && isRunAbove({ upper: last, lower: run })
        ? [...joined.slice(0, -1), { ...last, bottom: run.bottom }]
        : [...joined, run];
    }, []);
}

/** Where the ground of a bar that ended is cut between the next two bars. */
function _getCutFromRun({
  run: { top, bottom },
  lane: { y, half },
  hasUpper,
  hasLower,
}: Readonly<{
  run: BarRun;
  lane: LeaderLane;
  hasUpper: boolean;
  hasLower: boolean;
}>): Readonly<{ upTo: number; from: number }> {
  if (y + half > top && y - half < bottom) {
    return { upTo: Math.max(top, y - half), from: Math.min(bottom, y + half) };
  }
  const at =
    hasUpper && hasLower ? (top + bottom) / 2 : hasUpper ? bottom : top;
  return { upTo: at, from: at };
}

/**
 * The runs behind the end of a bar. The bars next to it in each cell take its
 * ground over, all but the lane of its leader. So a run only ever grows from
 * the origin to the end of its bar.
 */
export function getRunsPastBar({
  runs,
  lane,
}: Readonly<{ runs: readonly BarRun[]; lane: LeaderLane }>): BarRun[] {
  const isNext = ({
    upper,
    lower,
  }: Readonly<{ upper?: BarRun; lower?: BarRun }>): boolean => {
    return Boolean(
      upper &&
      lower &&
      upper.cell === lower.cell &&
      isRunAbove({ upper, lower }),
    );
  };
  return runs.flatMap((run, place) => {
    if (run.index === lane.index) {
      return [];
    }
    const [before, after] = [runs[place - 1], runs[place + 1]];
    const isUnder =
      before?.index === lane.index && isNext({ upper: before, lower: run });
    const isOver =
      after?.index === lane.index && isNext({ upper: run, lower: after });
    const top = isUnder
      ? _getCutFromRun({
          run: before,
          lane,
          hasUpper: isNext({ upper: runs[place - 2], lower: before }),
          hasLower: true,
        }).from
      : run.top;
    const bottom = isOver
      ? _getCutFromRun({
          run: after,
          lane,
          hasUpper: true,
          hasLower: isNext({ upper: after, lower: runs[place + 2] }),
        }).upTo
      : run.bottom;
    return [{ ...run, top, bottom }];
  });
}
