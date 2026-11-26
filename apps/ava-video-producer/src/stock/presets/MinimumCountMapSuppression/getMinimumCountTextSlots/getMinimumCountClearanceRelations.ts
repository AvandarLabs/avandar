import { makePublicCellsFromInput } from "../makePublicCellsFromInput";
import type { StockTextNeighbors } from "../../../primitives/stockTextSlots";
import type { Input } from "../MinimumCountMapSuppression.schema";

type DirectedPair = Readonly<{
  first: string;
  second: string;
  axis: "vertical" | "horizontal";
}>;

const STATIC_SLOT_IDS: readonly string[] = [
  "copy.context",
  "copy.before",
  "copy.after",
  "labels.local",
  "labels.public",
  "minimum",
  "labels.suppressed",
  "labels.zero",
  "labels.missing",
];

const STATIC_CLEARANCE_PAIRS: readonly DirectedPair[] = [
  { first: "copy.context", second: "copy.before", axis: "vertical" },
  { first: "copy.context", second: "copy.after", axis: "vertical" },
  { first: "copy.context", second: "labels.local", axis: "vertical" },
  { first: "copy.context", second: "labels.public", axis: "vertical" },
  { first: "copy.context", second: "minimum", axis: "vertical" },
  { first: "copy.context", second: "labels.suppressed", axis: "vertical" },
  { first: "copy.context", second: "labels.zero", axis: "vertical" },
  { first: "copy.context", second: "labels.missing", axis: "vertical" },
  { first: "copy.before", second: "labels.local", axis: "vertical" },
  { first: "copy.before", second: "labels.suppressed", axis: "vertical" },
  { first: "copy.before", second: "labels.zero", axis: "vertical" },
  { first: "copy.after", second: "labels.public", axis: "vertical" },
  { first: "copy.after", second: "labels.zero", axis: "vertical" },
  { first: "copy.after", second: "labels.missing", axis: "vertical" },
  { first: "labels.local", second: "labels.suppressed", axis: "vertical" },
  { first: "labels.local", second: "labels.zero", axis: "vertical" },
  { first: "labels.public", second: "labels.zero", axis: "vertical" },
  { first: "labels.public", second: "labels.missing", axis: "vertical" },
  { first: "minimum", second: "labels.zero", axis: "vertical" },
  { first: "copy.before", second: "copy.after", axis: "horizontal" },
  { first: "labels.local", second: "labels.public", axis: "horizontal" },
  { first: "labels.suppressed", second: "labels.zero", axis: "horizontal" },
  { first: "labels.suppressed", second: "labels.missing", axis: "horizontal" },
  { first: "labels.zero", second: "labels.missing", axis: "horizontal" },
];

function _createSymmetricRelations(
  slotIds: readonly string[],
  pairs: readonly DirectedPair[],
): StockTextNeighbors[] {
  const relationMap = new Map(
    slotIds.map((slotId) => {
      return [
        slotId,
        {
          above: new Set<string>(),
          below: new Set<string>(),
          left: new Set<string>(),
          right: new Set<string>(),
        },
      ];
    }),
  );
  pairs.forEach(({ first, second, axis }) => {
    const firstEntry = relationMap.get(first);
    const secondEntry = relationMap.get(second);
    if (!firstEntry || !secondEntry || first === second) {
      return;
    }
    if (axis === "vertical") {
      firstEntry.below.add(second);
      secondEntry.above.add(first);
    } else {
      firstEntry.right.add(second);
      secondEntry.left.add(first);
    }
  });
  return slotIds.map((slotId) => {
    const entry = relationMap.get(slotId);
    return {
      slotId,
      above: [...(entry?.above ?? [])],
      below: [...(entry?.below ?? [])],
      left: [...(entry?.left ?? [])],
      right: [...(entry?.right ?? [])],
    };
  });
}

function _createCellPairs(input: Readonly<Input>): {
  slotIds: string[];
  pairs: DirectedPair[];
} {
  const slotIds: string[] = [];
  const pairs: DirectedPair[] = [];
  makePublicCellsFromInput(input).forEach((cell) => {
    const rawCell = input.cells[cell.index];
    const localLabel = `cells.${cell.index}.local.label`;
    const localCount = `cells.${cell.index}.local.count`;
    const publicLabel = `cells.${cell.index}.public.label`;
    const publicCount = `cells.${cell.index}.public.count`;
    slotIds.push(localLabel, publicLabel);
    if (input.showLocalCounts && rawCell.count !== null) {
      slotIds.push(localCount);
      pairs.push({ first: localLabel, second: localCount, axis: "vertical" });
    }
    if (cell.value !== undefined) {
      slotIds.push(publicCount);
      pairs.push({ first: publicLabel, second: publicCount, axis: "vertical" });
    }
  });
  return { slotIds, pairs };
}

/**
 * Returns symmetric transitive directional text-to-text clearance relations
 * for `getMinimumCountTextSlots`.
 */
export function getMinimumCountClearanceRelations(
  input: Readonly<Input>,
): StockTextNeighbors[] {
  const cellData = _createCellPairs(input);
  return _createSymmetricRelations(
    [...STATIC_SLOT_IDS, ...cellData.slotIds],
    [...STATIC_CLEARANCE_PAIRS, ...cellData.pairs],
  );
}
