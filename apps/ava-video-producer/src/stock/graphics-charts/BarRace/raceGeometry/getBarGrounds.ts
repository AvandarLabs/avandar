import { ROW, SEAM } from "../BarRace.constants";
import {
  getJoinedRuns,
  getRunsFromBoxes,
  getRunsPastBar,
  isRunAbove,
} from "./barRunHelpers";
import type { BarBox, BarRun, LeaderLane } from "./raceGeometry.types";
import { prop } from "@avandar/utils";

/** The runs from one upright line to the next one. */
type Column = { from: number; runs: readonly BarRun[] };
type Columns = {
  columns: readonly Column[];
  lanes: readonly LeaderLane[];
};

/** The ground of every bar, and the lane its leader leaves it in. */
export type BarGrounds = {
  /** Each bar's own rectangles. Nothing else may paint there. */
  patches: ReadonlyArray<readonly BarBox[]>;
  /** One lane per bar, in the order of the bars. */
  lanes: readonly LeaderLane[];
};

/** The least height in which a leader has room, where a bar has that much. */
const LANE_ROOM = 4;
/** The part of a thin stripe that a seam may take on either side. */
const SEAM_SHARE = 1 / 7;
/** How far two patches of one bar reach into each other. */
const JOINT = 1;

/** The lane of a bar's leader: in the bar's own ground, near its middle. */
function _getLaneFromRuns({
  runs,
  index,
  box,
  leaderWidth,
}: Readonly<{
  runs: readonly BarRun[];
  index: number;
  box: BarBox;
  leaderWidth: number;
}>): LeaderLane {
  const middle = box.top + ROW.height / 2;
  const own = getJoinedRuns({ runs, index }).map(({ top, bottom }) => {
    const height = bottom - top;
    const half = Math.min(leaderWidth / 2 + SEAM, height / 2);
    const y = Math.min(bottom - half, Math.max(top + half, middle));
    return { height, y, distance: Math.abs(y - middle) };
  });
  const tallest = Math.max(
    ...own.map(prop("height")),
  );
  const [{ y, height }] = own
    .filter((run) => {
      return run.height >= Math.min(LANE_ROOM, tallest);
    })
    .sort((first, second) => {
      return first.distance - second.distance;
    });
  return { index, y, half: Math.min(leaderWidth / 2 + SEAM, height / 2) };
}

/** Cuts the chart at the end of every bar, from the shortest to the longest. */
function _getColumnsFromBoxes({
  boxes,
  leaderWidth,
}: Readonly<{ boxes: readonly BarBox[]; leaderWidth: number }>): Columns {
  const steps = boxes
    .flatMap(({ right }, index) => {
      // The next bars grow a seam's width behind the end of this one.
      return [
        { x: right, index, isEnd: true },
        { x: right + SEAM, index, isEnd: false },
      ];
    })
    .sort((first, second) => {
      return first.x - second.x;
    });
  const start = { from: -Infinity, runs: getRunsFromBoxes(boxes) };
  return steps.reduce<Columns>(
    ({ columns, lanes }, { x, index, isEnd }) => {
      const { runs } = columns[columns.length - 1];
      const box = boxes[index];
      const lane = isEnd
        ? _getLaneFromRuns({ runs, index, box, leaderWidth })
        : lanes[index];
      return isEnd
        ? { columns, lanes: Object.assign([...lanes], { [index]: lane }) }
        : {
            columns: [
              ...columns,
              { from: x, runs: getRunsPastBar({ runs, lane }) },
            ],
            lanes,
          };
    },
    { columns: [start], lanes: [] },
  );
}

/** A bar's runs in one column, with bare ground where another bar touches. */
function _getInkFromRuns({
  runs,
  index,
}: Readonly<{ runs: readonly BarRun[]; index: number }>): BarRun[] {
  return getJoinedRuns({ runs, index }).map((run) => {
    const inset = Math.min(SEAM / 2, (run.bottom - run.top) * SEAM_SHARE);
    const isTouched = (side: "above" | "below"): boolean => {
      return runs.some((other) => {
        return (
          other.index !== index &&
          (side === "above"
            ? isRunAbove({ upper: other, lower: run })
            : isRunAbove({ upper: run, lower: other }))
        );
      });
    };
    return {
      ...run,
      top: run.top + (isTouched("above") ? inset : 0),
      bottom: run.bottom - (isTouched("below") ? inset : 0),
    };
  });
}

/** Adds a piece, or makes one longer that ends where it starts. */
function _joinToLevelPiece(
  pieces: readonly BarBox[],
  piece: Readonly<BarBox>,
): BarBox[] {
  const isLevel = ({ right, top, bottom }: Readonly<BarBox>): boolean => {
    return right === piece.left && top === piece.top && bottom === piece.bottom;
  };
  return pieces.some(isLevel)
    ? pieces.map((before) => {
        return isLevel(before) ? { ...before, right: piece.right } : before;
      })
    : [...pieces, piece];
}

/** One bar's rectangles, column by column, that hold together at the joints. */
function _getPatches({
  columns,
  box: { left, right },
  index,
}: Readonly<{
  columns: readonly Column[];
  box: BarBox;
  index: number;
}>): BarBox[] {
  const pieces = columns
    .flatMap(({ from, runs }, place) => {
      const until = Math.min(right, columns[place + 1]?.from ?? right);
      const start = Math.max(left, from);
      const ink = until > start ? _getInkFromRuns({ runs, index }) : [];
      return ink.map(({ top, bottom }) => {
        return { left: start, right: until, top, bottom };
      });
    })
    .reduce<BarBox[]>(_joinToLevelPiece, []);
  const joints = pieces.flatMap((piece) => {
    const { right: x } = piece;
    return pieces.flatMap((neighbor) => {
      const top = Math.max(piece.top, neighbor.top);
      const bottom = Math.min(piece.bottom, neighbor.bottom);
      return neighbor.left === x && bottom > top
        ? [{ left: x - JOINT, right: x + JOINT, top, bottom }]
        : [];
    });
  });
  return [...pieces, ...joints];
}

/**
 * Shares the ground out between bars whose rows meet. Every bar keeps
 * stripes of its own from the origin to its end, and behind that end the
 * others leave a lane for its leader. Read by `getRaceDrawing`.
 */
export function getBarGrounds(
  options: Readonly<{ boxes: readonly BarBox[]; leaderWidth: number }>,
): BarGrounds {
  const { columns, lanes } = _getColumnsFromBoxes(options);
  return {
    lanes,
    patches: options.boxes.map((box, index) => {
      return _getPatches({ columns, box, index });
    }),
  };
}
