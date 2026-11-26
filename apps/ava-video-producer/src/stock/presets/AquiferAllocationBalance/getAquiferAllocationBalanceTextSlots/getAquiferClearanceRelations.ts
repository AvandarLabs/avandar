import type { StockTextNeighbors } from "../../../primitives/stockTextSlots";
import type { Input } from "../AquiferAllocationBalance.schema";

type RelationBucket = {
  above: Set<string>;
  below: Set<string>;
  left: Set<string>;
  right: Set<string>;
};

function _getRowRelations(ids: readonly string[]): StockTextNeighbors[] {
  return ids.map((slotId, index) => {
    return {
      slotId,
      left: ids.slice(0, index),
      right: ids.slice(index + 1),
    };
  });
}

function _addVerticalChain(
  levels: ReadonlyArray<readonly string[]>,
): StockTextNeighbors[] {
  return levels.flatMap((level, index) => {
    const above = levels.slice(0, index).flat();
    const below = levels.slice(index + 1).flat();
    return level.map((slotId) => {
      return { slotId, above, below };
    });
  });
}

function _appendToBucket(
  bucket: RelationBucket,
  entry: Readonly<StockTextNeighbors>,
): void {
  (entry.above ?? []).forEach((id) => {
    bucket.above.add(id);
  });
  (entry.below ?? []).forEach((id) => {
    bucket.below.add(id);
  });
  (entry.left ?? []).forEach((id) => {
    bucket.left.add(id);
  });
  (entry.right ?? []).forEach((id) => {
    bucket.right.add(id);
  });
}

function _mergeRelationMaps(
  entries: readonly StockTextNeighbors[],
): StockTextNeighbors[] {
  const byId = new Map<string, RelationBucket>();
  entries.forEach((entry) => {
    const bucket = byId.get(entry.slotId) ?? {
      above: new Set<string>(),
      below: new Set<string>(),
      left: new Set<string>(),
      right: new Set<string>(),
    };
    byId.set(entry.slotId, bucket);
    _appendToBucket(bucket, entry);
  });
  return [...byId.entries()].map(([slotId, sets]) => {
    return {
      slotId,
      above: [...sets.above],
      below: [...sets.below],
      left: [...sets.left],
      right: [...sets.right],
    };
  });
}

function _getLeftColumnChains(): StockTextNeighbors[] {
  const col0 = [
    ["boundary.label"],
    ["boundary.scopeLabel"],
    ["decision.actorLabel"],
    ["flowKeys.recharge"],
    ["cutaway.requested"],
    ["budget.initial.label"],
    ["budget.initial.value"],
    ["budget.final.label"],
    ["budget.final.value"],
    ["copy.disclaimer"],
  ];
  const col1 = [
    ["boundary.label"],
    ["boundary.scopeLabel"],
    ["decision.actorLabel"],
    ["budget.recharge.label"],
    ["budget.recharge.key", "budget.recharge.value"],
    ["budget.requested.label"],
    ["budget.requested.value"],
    ["copy.disclaimer"],
  ];
  return [..._addVerticalChain(col0), ..._addVerticalChain(col1)];
}

function _getRightColumnChains(input: Readonly<Input>): StockTextNeighbors[] {
  const col2 = [
    ["boundary.periodLabel"],
    ["boundary.scopeLabel"],
    ["decision.actionLabel"],
    ["budget.natural.label"],
    ["budget.natural.key", "budget.natural.value"],
    ...(input.showUnallocatedRequest
      ? [
          ["budget.unallocated.label"],
          ["budget.unallocated.key", "budget.unallocated.value"],
        ]
      : []),
    ["copy.disclaimer"],
  ];
  const col3 = [
    ["boundary.periodLabel"],
    ["boundary.scopeLabel"],
    ["decision.actionLabel"],
    ["flowKeys.approved"],
    ["flowKeys.natural"],
    ["copy.unit"],
    ["budget.approved.label"],
    ["budget.approved.key", "budget.approved.value"],
    ["copy.disclaimer"],
  ];
  return [..._addVerticalChain(col2), ..._addVerticalChain(col3)];
}

function _getColumnChains(input: Readonly<Input>): StockTextNeighbors[] {
  return [..._getLeftColumnChains(), ..._getRightColumnChains(input)];
}

function _getHorizontalRowRelations(
  input: Readonly<Input>,
): StockTextNeighbors[] {
  const row0Labels = [
    "budget.initial.label",
    "budget.recharge.label",
    "budget.natural.label",
    "budget.approved.label",
  ];
  const row0Values = [
    "budget.initial.value",
    "budget.recharge.key",
    "budget.recharge.value",
    "budget.natural.key",
    "budget.natural.value",
    "budget.approved.key",
    "budget.approved.value",
  ];
  const row1Labels = [
    "budget.final.label",
    "budget.requested.label",
    ...(input.showUnallocatedRequest ? ["budget.unallocated.label"] : []),
  ];
  const row1Values = [
    "budget.final.value",
    "budget.requested.value",
    ...(input.showUnallocatedRequest
      ? ["budget.unallocated.key", "budget.unallocated.value"]
      : []),
  ];
  return [
    ..._getRowRelations(["boundary.label", "boundary.periodLabel"]),
    ..._getRowRelations(["decision.actorLabel", "decision.actionLabel"]),
    ..._getRowRelations(row0Labels),
    ..._getRowRelations(row0Values),
    ..._getRowRelations(row1Labels),
    ..._getRowRelations(row1Values),
  ];
}

/**
 * Returns symmetric transitive horizontal and vertical clearance relations
 * across captions, cutaway markers, two-row budget terms, and disclaimer.
 */
export function getAquiferClearanceRelations(
  input: Readonly<Input>,
): StockTextNeighbors[] {
  return _mergeRelationMaps([
    ..._getHorizontalRowRelations(input),
    ..._getColumnChains(input),
  ]);
}
