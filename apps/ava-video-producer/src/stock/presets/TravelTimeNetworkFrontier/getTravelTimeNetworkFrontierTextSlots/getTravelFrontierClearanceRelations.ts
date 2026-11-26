import type { StockTextNeighbors } from "../../../primitives/stockTextSlots";
import type { Input } from "../TravelTimeNetworkFrontier.schema";

function _getHeaderRelations(input: Readonly<Input>): StockTextNeighbors[] {
  const firstRowBelow = [
    "nodes.0.index",
    "nodes.0.label",
    ...(input.showCosts ? ["nodes.0.cost"] : []),
  ];
  return [
    { slotId: "modeLabel", below: ["budgetMinutes"] },
    { slotId: "budgetMinutes", above: ["modeLabel"], below: firstRowBelow },
  ];
}

function _getRowVerticalNeighbors(
  index: number,
  count: number,
  field: "index" | "label" | "cost",
  rightRailIds: readonly string[],
): Pick<StockTextNeighbors, "above" | "below"> {
  const isLast = index + 1 === count;
  return {
    above: index === 0 ? ["budgetMinutes"] : [`nodes.${index - 1}.${field}`],
    below: !isLast
      ? [`nodes.${index + 1}.${field}`]
      : rightRailIds.length
        ? rightRailIds
        : undefined,
  };
}

function _getLedgerRelations(input: Readonly<Input>): StockTextNeighbors[] {
  const count = input.nodes.length;
  const rightRailIds = input.showCosts
    ? input.roads.flatMap((_road, index) => {
        return index >= 2 && index < 4
          ? [`roads.${index}.id`, `roads.${index}.minutes`]
          : [];
      })
    : [];
  return input.nodes.flatMap((_node, index) => {
    const base: StockTextNeighbors[] = [
      {
        slotId: `nodes.${index}.index`,
        ..._getRowVerticalNeighbors(index, count, "index", rightRailIds),
        right: [`nodes.${index}.label`],
      },
      {
        slotId: `nodes.${index}.label`,
        ..._getRowVerticalNeighbors(index, count, "label", rightRailIds),
        left: [`nodes.${index}.index`],
        right: input.showCosts ? [`nodes.${index}.cost`] : undefined,
      },
    ];
    return input.showCosts
      ? [
          ...base,
          {
            slotId: `nodes.${index}.cost`,
            ..._getRowVerticalNeighbors(index, count, "cost", rightRailIds),
            left: [`nodes.${index}.label`],
          },
        ]
      : base;
  });
}

function _getRoadCostRelations(input: Readonly<Input>): StockTextNeighbors[] {
  if (!input.showCosts) {
    return [];
  }
  const roadCount = input.roads.length;
  const lastLedger = input.nodes.length - 1;
  const ledgerAbove = [
    `nodes.${lastLedger}.index`,
    `nodes.${lastLedger}.label`,
    `nodes.${lastLedger}.cost`,
  ];
  return input.roads.flatMap((_road, index) => {
    const col = index % 4;
    const row = Math.floor(index / 4);
    const hasBelow = index + 4 < roadCount;
    const hasRightCol = col < 3 && index + 1 < roadCount;
    const aboveId =
      row > 0 ? [`roads.${index - 4}.id`] : col >= 2 ? ledgerAbove : undefined;
    const aboveMinutes =
      row > 0
        ? [`roads.${index - 4}.minutes`]
        : col >= 2
          ? ledgerAbove
          : undefined;
    return [
      {
        slotId: `roads.${index}.id`,
        above: aboveId,
        below: hasBelow ? [`roads.${index + 4}.id`] : undefined,
        left: col > 0 ? [`roads.${index - 1}.minutes`] : undefined,
        right: [`roads.${index}.minutes`],
      },
      {
        slotId: `roads.${index}.minutes`,
        above: aboveMinutes,
        below: hasBelow ? [`roads.${index + 4}.minutes`] : undefined,
        left: [`roads.${index}.id`],
        right: hasRightCol ? [`roads.${index + 1}.id`] : undefined,
      },
    ];
  });
}

/**
 * Returns symmetric text-to-text clearance relations across the header,
 * destination ledger, and optional road cost rail.
 */
export function getTravelFrontierClearanceRelations(
  input: Readonly<Input>,
): StockTextNeighbors[] {
  return [
    ..._getHeaderRelations(input),
    ..._getLedgerRelations(input),
    ..._getRoadCostRelations(input),
  ];
}
