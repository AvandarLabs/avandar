import type { StockTextNeighbors } from "../../../primitives/stockTextSlots";
import type { Input } from "../PortableWorkTransfer.schema";

type RelationSets = {
  above: Set<string>;
  below: Set<string>;
  left: Set<string>;
  right: Set<string>;
};

type RelationMap = Map<string, RelationSets>;

function _ensureEntry(map: RelationMap, slotId: string): RelationSets {
  const existing = map.get(slotId);
  if (existing) {
    return existing;
  }
  const created: RelationSets = {
    above: new Set<string>(),
    below: new Set<string>(),
    left: new Set<string>(),
    right: new Set<string>(),
  };
  map.set(slotId, created);
  return created;
}

function _addVerticalPair(
  map: RelationMap,
  upper: string,
  lower: string,
): void {
  _ensureEntry(map, upper).below.add(lower);
  _ensureEntry(map, lower).above.add(upper);
}

function _addHorizontalPair(
  map: RelationMap,
  leftId: string,
  rightId: string,
): void {
  _ensureEntry(map, leftId).right.add(rightId);
  _ensureEntry(map, rightId).left.add(leftId);
}

function _addVerticalChain(
  map: RelationMap,
  orderedIds: readonly string[],
): void {
  orderedIds.forEach((upper, upperIndex) => {
    orderedIds.slice(upperIndex + 1).forEach((lower) => {
      _addVerticalPair(map, upper, lower);
    });
  });
}

function _addHorizontalChain(
  map: RelationMap,
  orderedIds: readonly string[],
): void {
  orderedIds.forEach((leftId, leftIndex) => {
    orderedIds.slice(leftIndex + 1).forEach((rightId) => {
      _addHorizontalPair(map, leftId, rightId);
    });
  });
}

function _addArtifactClearances(
  map: RelationMap,
  input: Readonly<Input>,
  hasClosedCover: boolean,
): void {
  if (input.showIdentityTabs) {
    input.artifacts.forEach((_artifact, index) => {
      _addVerticalPair(
        map,
        `artifacts.${index}.original.label`,
        `artifacts.${index}.original.id`,
      );
      _addVerticalPair(
        map,
        `artifacts.${index}.copy.label`,
        `artifacts.${index}.copy.id`,
      );
    });
  }
  if (hasClosedCover) {
    _addVerticalChain(
      map,
      input.artifacts.map((_artifact, index) => {
        return `artifacts.${index}.cover.label`;
      }),
    );
  }
}

/**
 * Builds symmetric transitive vertical and horizontal text-to-text clearance
 * relations for every coexisting slot pair in `portable-work-transfer`.
 */
export function getTransferClearanceRelations(
  input: Readonly<Input>,
  hasClosedCover: boolean,
): StockTextNeighbors[] {
  const map: RelationMap = new Map();
  const isAccepted = input.transferState === "accepted";

  _addHorizontalChain(map, ["tools.source", "ownerLabel", "tools.destination"]);
  _addVerticalChain(map, [
    "tools.source",
    "labels.originals",
    "labels.example",
  ]);
  _addVerticalPair(map, "ownerLabel", "labels.copies");
  _addVerticalPair(map, "tools.destination", "labels.portable");
  _addHorizontalPair(map, "labels.originals", "labels.copies");
  _addHorizontalPair(map, "labels.originals", "labels.portable");
  if (isAccepted) {
    _addVerticalPair(map, "ownerLabel", "labels.received");
    _addHorizontalPair(map, "labels.originals", "labels.received");
  } else {
    _addVerticalPair(map, "tools.destination", "labels.pending");
    _addHorizontalPair(map, "labels.originals", "labels.pending");
  }
  _addArtifactClearances(map, input, hasClosedCover);

  return [...map.entries()].map(([slotId, sets]) => {
    return {
      slotId,
      above: [...sets.above],
      below: [...sets.below],
      left: [...sets.left],
      right: [...sets.right],
    };
  });
}
