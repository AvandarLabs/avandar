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

function _addVerticalPair(
  upper: string,
  lower: string,
): readonly StockTextNeighbors[] {
  return [
    { slotId: upper, below: [lower] },
    { slotId: lower, above: [upper] },
  ];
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

function _getCaptionAndCutawayRelations(): StockTextNeighbors[] {
  return [
    ..._getRowRelations(["boundary.label", "boundary.periodLabel"]),
    ..._getRowRelations(["decision.actorLabel", "decision.actionLabel"]),
    ..._addVerticalPair("boundary.label", "boundary.scopeLabel"),
    ..._addVerticalPair("boundary.periodLabel", "boundary.scopeLabel"),
    ..._addVerticalPair("boundary.scopeLabel", "decision.actorLabel"),
    ..._addVerticalPair("boundary.scopeLabel", "decision.actionLabel"),
    ..._addVerticalPair("decision.actorLabel", "flowKeys.recharge"),
    ..._addVerticalPair("flowKeys.recharge", "cutaway.requested"),
    ..._addVerticalPair("cutaway.requested", "budget.initial.label"),
    ..._addVerticalPair("decision.actionLabel", "flowKeys.approved"),
    ..._addVerticalPair("flowKeys.approved", "flowKeys.natural"),
    ..._addVerticalPair("flowKeys.natural", "copy.unit"),
    ..._addVerticalPair("copy.unit", "budget.approved.label"),
  ];
}

function _getBudgetVerticalPairs(input: Readonly<Input>): StockTextNeighbors[] {
  const fixedPairs: StockTextNeighbors[] = [
    ..._addVerticalPair("budget.initial.label", "budget.initial.value"),
    ..._addVerticalPair("budget.initial.value", "budget.final.label"),
    ..._addVerticalPair("budget.final.label", "budget.final.value"),
    ..._addVerticalPair("budget.final.value", "copy.disclaimer"),
    ..._addVerticalPair("budget.recharge.label", "budget.recharge.key"),
    ..._addVerticalPair("budget.recharge.label", "budget.recharge.value"),
    ..._addVerticalPair("budget.recharge.key", "budget.requested.label"),
    ..._addVerticalPair("budget.recharge.value", "budget.requested.label"),
    ..._addVerticalPair("budget.requested.label", "budget.requested.value"),
    ..._addVerticalPair("budget.requested.value", "copy.disclaimer"),
    ..._addVerticalPair("budget.natural.label", "budget.natural.key"),
    ..._addVerticalPair("budget.natural.label", "budget.natural.value"),
    ..._addVerticalPair("budget.approved.label", "budget.approved.key"),
    ..._addVerticalPair("budget.approved.label", "budget.approved.value"),
    ..._addVerticalPair("budget.approved.key", "copy.disclaimer"),
    ..._addVerticalPair("budget.approved.value", "copy.disclaimer"),
  ];
  const unallocatedPairs: StockTextNeighbors[] = input.showUnallocatedRequest
    ? [
        ..._addVerticalPair("budget.natural.key", "budget.unallocated.label"),
        ..._addVerticalPair("budget.natural.value", "budget.unallocated.label"),
        ..._addVerticalPair(
          "budget.unallocated.label",
          "budget.unallocated.key",
        ),
        ..._addVerticalPair(
          "budget.unallocated.label",
          "budget.unallocated.value",
        ),
        ..._addVerticalPair("budget.unallocated.key", "copy.disclaimer"),
        ..._addVerticalPair("budget.unallocated.value", "copy.disclaimer"),
      ]
    : [
        ..._addVerticalPair("budget.natural.key", "copy.disclaimer"),
        ..._addVerticalPair("budget.natural.value", "copy.disclaimer"),
      ];
  return [...fixedPairs, ...unallocatedPairs];
}

function _getBudgetGridRelations(input: Readonly<Input>): StockTextNeighbors[] {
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
    ..._getRowRelations(row0Labels),
    ..._getRowRelations(row0Values),
    ..._getRowRelations(row1Labels),
    ..._getRowRelations(row1Values),
    ..._getBudgetVerticalPairs(input),
  ];
}

/**
 * Returns symmetric horizontal and vertical clearance relations across
 * captions, cutaway markers, two-row budget terms, and disclaimer.
 */
export function getAquiferClearanceRelations(
  input: Readonly<Input>,
): StockTextNeighbors[] {
  return _mergeRelationMaps([
    ..._getCaptionAndCutawayRelations(),
    ..._getBudgetGridRelations(input),
  ]);
}
