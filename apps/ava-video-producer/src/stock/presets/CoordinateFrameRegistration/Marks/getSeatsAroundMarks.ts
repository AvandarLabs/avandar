import { prop } from "@avandar/utils";
import { GRID, type GridName } from "../registrationPlaces.constants";
import {
  getCandidateFromBox,
  getWithin,
  INSET,
  isBoxClearOfMarks,
  isClearOfPlates,
  isLeaderClearOfMarks,
  PLATE,
  type Candidate,
  type PlatedMark,
} from "./plateGeometry";

/** The distances from a mark to its plates that are tried, closest first. */
const DISTANCES = [2.5, 8, 14, 22, 32, 44, 58, 74] as const;
/** The directions around a mark, in the order in which they are tried. */
const TURNS = [0, 8, 4, 12, 2, 14, 6, 10, 1, 15, 7, 9, 3, 13, 5, 11] as const;
/** The part of the circle between two directions. */
const TURN = Math.PI / 8;
/** The most ways that are followed for each mark. */
const MOST_OPTIONS = 12;

/** Places for the plates of a mark on all its sides, moved into the grid. */
function _getCandidates({
  mark,
  grid,
}: Readonly<{ mark: PlatedMark; grid: GridName }>): Candidate[] {
  const { point, reach, landmarks } = mark;
  const width = landmarks.length * PLATE.width;
  const { height } = PLATE;
  const [left, top] = [GRID.left[grid] + INSET, GRID.top + INSET];
  const inner = GRID.size - 2 * INSET;
  return DISTANCES.flatMap((distance) => {
    return TURNS.map((turn) => {
      const [across, down] = [Math.cos(turn * TURN), Math.sin(turn * TURN)];
      // From the middle of the plates to their edge, seen from the mark.
      const depth = (Math.abs(across) * width + Math.abs(down) * height) / 2;
      const away = reach + distance + depth;
      const corner = {
        x: getWithin({
          value: point.x + across * away - width / 2,
          least: left,
          most: left + inner - width,
        }),
        y: getWithin({
          value: point.y + down * away - height / 2,
          least: top,
          most: top + inner - height,
        }),
      };
      return getCandidateFromBox({
        mark,
        box: {
          left: corner.x,
          top: corner.y,
          right: corner.x + width,
          bottom: corner.y + height,
        },
      });
    });
  });
}

/** One candidate for each list, the first ones that all keep apart. */
function _getFirstClear({
  options,
  chosen = [],
}: Readonly<{
  options: ReadonlyArray<readonly Candidate[]>;
  /** Those of the lists before, which are already settled. */
  chosen?: readonly Candidate[];
}>): readonly Candidate[] | undefined {
  if (chosen.length === options.length) {
    return chosen;
  }
  const free = options[chosen.length]
    .filter((candidate) => {
      return chosen.every((other) => {
        return isClearOfPlates([candidate, other]);
      });
    })
    .slice(0, MOST_OPTIONS);
  return free.reduce<readonly Candidate[] | undefined>((found, candidate) => {
    return found ?? _getFirstClear({ options, chosen: [...chosen, candidate] });
  }, undefined);
}

/**
 * Plates for each mark, somewhere around it and as close as the others allow.
 * Undefined if they cannot all be kept apart this way.
 */
export function getSeatsAroundMarks({
  open,
  marks,
  grid,
}: Readonly<{
  /** The marks that need plates. */
  open: readonly PlatedMark[];
  /** All marks of the grid. */
  marks: readonly PlatedMark[];
  grid: GridName;
}>): Candidate[] | undefined {
  // The mark with the least choice chooses first.
  const choices = open
    .map((mark) => {
      const others = marks.filter((other) => {
        return other !== mark;
      });
      const options = _getCandidates({ mark, grid }).filter((candidate) => {
        return (
          isBoxClearOfMarks({ candidate, others: marks }) &&
          isLeaderClearOfMarks({ candidate, mark, others })
        );
      });
      return { mark, options };
    })
    .sort((one, other) => {
      return one.options.length - other.options.length;
    });
  const seats = _getFirstClear({ options: choices.map(prop("options")) });
  return (
    seats &&
    open.map((mark) => {
      const index = choices.findIndex((choice) => {
        return choice.mark === mark;
      });
      return seats[index];
    })
  );
}
