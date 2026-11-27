import type { StockTextNeighbors } from "../../../primitives/stockTextSlots";
import type { Input } from "../TravelTimeNetworkFrontier.schema";

type NeighborSets = {
  above: Set<string>;
  below: Set<string>;
  left: Set<string>;
  right: Set<string>;
};

function _ensureEntry(
  map: Map<string, NeighborSets>,
  slotId: string,
): NeighborSets {
  const existing = map.get(slotId);
  if (existing) {
    return existing;
  }
  const created: NeighborSets = {
    above: new Set<string>(),
    below: new Set<string>(),
    left: new Set<string>(),
    right: new Set<string>(),
  };
  map.set(slotId, created);
  return created;
}

function _linkPairs(
  map: Map<string, NeighborSets>,
  firstIds: readonly string[],
  secondIds: readonly string[],
  axis: "vertical" | "horizontal",
): void {
  firstIds.forEach((firstId) => {
    const first = _ensureEntry(map, firstId);
    secondIds.forEach((secondId) => {
      if (firstId === secondId) {
        return;
      }
      const second = _ensureEntry(map, secondId);
      if (axis === "vertical") {
        first.below.add(secondId);
        second.above.add(firstId);
      } else {
        first.right.add(secondId);
        second.left.add(firstId);
      }
    });
  });
}

function _linkChain(
  map: Map<string, NeighborSets>,
  ids: readonly string[],
  axis: "vertical" | "horizontal",
): void {
  ids.forEach((firstId, index) => {
    _linkPairs(map, [firstId], ids.slice(index + 1), axis);
  });
}

function _getRightRailRoadIds(input: Readonly<Input>): string[] {
  if (!input.showCosts) {
    return [];
  }
  return input.roads.flatMap((_road, index) => {
    return index % 4 >= 2
      ? [`roads.${index}.id`, `roads.${index}.minutes`]
      : [];
  });
}

function _addLedgerRelations(
  map: Map<string, NeighborSets>,
  input: Readonly<Input>,
  rightRailIds: readonly string[],
): void {
  const indexIds = input.nodes.map((_node, index) => {
    return `nodes.${index}.index`;
  });
  const labelIds = input.nodes.map((_node, index) => {
    return `nodes.${index}.label`;
  });
  const costIds = input.showCosts
    ? input.nodes.map((_node, index) => {
        return `nodes.${index}.cost`;
      })
    : [];
  _linkChain(map, ["modeLabel", "budgetMinutes", ...indexIds], "vertical");
  _linkChain(map, ["modeLabel", "budgetMinutes", ...labelIds], "vertical");
  if (costIds.length > 0) {
    _linkChain(map, ["modeLabel", "budgetMinutes", ...costIds], "vertical");
  }
  if (rightRailIds.length > 0) {
    _linkPairs(
      map,
      ["modeLabel", "budgetMinutes", ...indexIds, ...labelIds, ...costIds],
      rightRailIds,
      "vertical",
    );
  }
  input.nodes.forEach((_node, index) => {
    _linkChain(
      map,
      [
        `nodes.${index}.index`,
        `nodes.${index}.label`,
        ...(input.showCosts ? [`nodes.${index}.cost`] : []),
      ],
      "horizontal",
    );
  });
}

function _addRoadCostRelations(
  map: Map<string, NeighborSets>,
  input: Readonly<Input>,
): void {
  if (!input.showCosts) {
    return;
  }
  const allRoadIds = input.roads.flatMap((_road, index) => {
    return [`roads.${index}.id`, `roads.${index}.minutes`];
  });
  _linkPairs(map, ["modeLabel"], allRoadIds, "vertical");
  [0, 1].forEach((row) => {
    const rowIds = input.roads.flatMap((_road, index) => {
      return Math.floor(index / 4) === row
        ? [`roads.${index}.id`, `roads.${index}.minutes`]
        : [];
    });
    _linkChain(map, rowIds, "horizontal");
  });
  input.roads.forEach((_road, index) => {
    if (index + 4 < input.roads.length) {
      _linkPairs(
        map,
        [`roads.${index}.id`],
        [`roads.${index + 4}.id`],
        "vertical",
      );
      _linkPairs(
        map,
        [`roads.${index}.minutes`],
        [`roads.${index + 4}.minutes`],
        "vertical",
      );
    }
  });
}

/**
 * Returns symmetric, transitively closed text-to-text clearance relations
 * across the header, destination ledger, and optional road cost rail.
 */
export function getTravelFrontierClearanceRelations(
  input: Readonly<Input>,
): StockTextNeighbors[] {
  const map = new Map<string, NeighborSets>();
  const rightRailIds = _getRightRailRoadIds(input);
  _addLedgerRelations(map, input, rightRailIds);
  _addRoadCostRelations(map, input);
  return [...map.entries()].map(([slotId, sets]) => {
    return {
      slotId,
      above: sets.above.size > 0 ? [...sets.above] : undefined,
      below: sets.below.size > 0 ? [...sets.below] : undefined,
      left: sets.left.size > 0 ? [...sets.left] : undefined,
      right: sets.right.size > 0 ? [...sets.right] : undefined,
    };
  });
}
