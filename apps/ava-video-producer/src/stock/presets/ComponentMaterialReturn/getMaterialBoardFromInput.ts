import { propEq } from "@avandar/utils";
import { getMaterialItemsFromInput } from "./getMaterialItemsFromInput";
import { getMaterialMovesFromInput } from "./getMaterialMovesFromInput";
import type { Input } from "./ComponentMaterialReturn.schema";
import type {
  MaterialDestination,
  MaterialMove,
} from "./getMaterialMovesFromInput";

/** A point on the stage. */
export type Point = { x: number; y: number };

/** Everything that stands on the bench, apart from the repair cradle. */
export type MaterialZoneName =
  | "residue"
  | "recycle"
  | "returned"
  | "assembled"
  | "replacement";

/** The sizes and places of one arrangement of the bench. */
export type MaterialBoard = {
  /** The size of a part, and from one to the next. */
  part: { width: number; height: number };
  pitch: Point;
  numColumns: number;
  /** What every zone stands on. */
  floor: number;
  /** Half the width of a zone, and the width of the words under it. */
  halfZone: number;
  wordWidth: number;
  /** The middle of each zone, and of the cradle between two of them. */
  middles: Record<MaterialZoneName | "cradle", number>;
};

/** Where one part stands, by its upper left corner. */
export type MaterialPlace = { source: Point; target: Point };

/** The heights that every board shares. */
export const BENCH = {
  /** The operator stands behind this edge. */
  edge: 146,
  /** The upper edge of a part that is carried, above all others. */
  lane: 150,
  /** From the parts to the floor they stand on. */
  gap: 5,
  /** How much lower than in the lane a part rests in the cradle. */
  cradleDrop: 12,
} as const;

/** Few parts: large ones, which leave room for their masses. */
const ROOMY: MaterialBoard = {
  part: { width: 56, height: 40 },
  pitch: { x: 62, y: 44 },
  numColumns: 2,
  floor: 284,
  halfZone: 65,
  wordWidth: 144,
  middles: {
    residue: 146,
    recycle: 296,
    returned: 446,
    cradle: 555,
    assembled: 664,
    replacement: 814,
  },
};

/** Many parts: small ones, close enough together for very short moves. */
const COMPACT: MaterialBoard = {
  part: { width: 26, height: 26 },
  pitch: { x: 31, y: 30 },
  numColumns: 3,
  floor: 272,
  halfZone: 49,
  wordWidth: 116,
  middles: {
    residue: 225,
    recycle: 345,
    returned: 465,
    cradle: 536,
    assembled: 615,
    replacement: 735,
  },
};
/** The most parts in one zone that the roomy board has space for. */
const MOST_ROOMY_PARTS = 4;

/** The parts that end in one zone. */
function _countLanded({
  moves,
  zone,
}: Readonly<{
  moves: readonly MaterialMove[];
  zone: MaterialDestination;
}>): number {
  return moves.filter(propEq("destination", zone)).length;
}

/** The arrangement of the bench that suits an input. */
export function getMaterialBoardFromInput(
  input: Readonly<Input>,
): MaterialBoard {
  const moves = getMaterialMovesFromInput(input);
  const most = Math.max(
    input.parts.length,
    input.replacementInputs.length,
    ...(["assembled", "recycle", "residue"] as const).map((zone) => {
      return _countLanded({ moves, zone });
    }),
  );
  return most > MOST_ROOMY_PARTS ? COMPACT : ROOMY;
}

/** The place in one column and one row of a zone, rows counted upward. */
function _getPlace({
  board: { part, pitch, numColumns, floor, middles },
  zone,
  column,
  row,
}: Readonly<{
  board: MaterialBoard;
  zone: MaterialZoneName;
  column: number;
  row: number;
}>): Point {
  const left = middles[zone] - part.width / 2;
  return {
    x: left + (column - (numColumns - 1) / 2) * pitch.x,
    y: floor - BENCH.gap - part.height - row * pitch.y,
  };
}

/** Parts leave from the top, so the first of them stand on the others. */
function _getSource({
  board,
  zone,
  index,
  count,
}: Readonly<{
  board: MaterialBoard;
  zone: MaterialZoneName;
  index: number;
  count: number;
}>): Point {
  const numUpper = Math.max(0, count - board.numColumns);
  return index < numUpper
    ? _getPlace({ board, zone, column: index, row: 1 })
    : _getPlace({ board, zone, column: index - numUpper, row: 0 });
}

/** Where every part starts, and where it ends on top of the ones before it. */
export function getMaterialPlaces({
  board,
  input,
}: Readonly<{ board: MaterialBoard; input: Input }>): MaterialPlace[] {
  const moves = getMaterialMovesFromInput(input);
  return getMaterialItemsFromInput(input).map(({ origin }, index) => {
    const isReturned = origin === "returned";
    const zone = moves[index].destination;
    const position = _countLanded({ moves: moves.slice(0, index), zone });
    return {
      source: _getSource({
        board,
        zone: isReturned ? "returned" : "replacement",
        index: isReturned ? index : index - input.parts.length,
        count: isReturned ? input.parts.length : input.replacementInputs.length,
      }),
      target: _getPlace({
        board,
        zone,
        column: position % board.numColumns,
        row: Math.floor(position / board.numColumns),
      }),
    };
  });
}
