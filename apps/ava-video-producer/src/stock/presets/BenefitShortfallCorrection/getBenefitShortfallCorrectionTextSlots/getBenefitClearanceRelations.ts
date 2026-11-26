import type { StockTextNeighbors } from "../../../primitives/stockTextSlots";
import type { Input } from "../BenefitShortfallCorrection.schema";

type RelationBucket = {
  above: Set<string>;
  below: Set<string>;
  left: Set<string>;
  right: Set<string>;
};

const QUANTITIES = ["stated", "received", "correction", "unresolved"] as const;

function _addRow(ids: readonly string[]): StockTextNeighbors[] {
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

function _appendBucket(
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

function _mergeRelations(
  entries: readonly StockTextNeighbors[],
): StockTextNeighbors[] {
  const buckets = new Map<string, RelationBucket>();
  entries.forEach((entry) => {
    const bucket = buckets.get(entry.slotId) ?? {
      above: new Set<string>(),
      below: new Set<string>(),
      left: new Set<string>(),
      right: new Set<string>(),
    };
    buckets.set(entry.slotId, bucket);
    _appendBucket(bucket, entry);
  });
  return [...buckets.entries()].map(([slotId, sets]) => {
    return {
      slotId,
      above: [...sets.above],
      below: [...sets.below],
      left: [...sets.left],
      right: [...sets.right],
    };
  });
}

function _getColumnChains(input: Readonly<Input>): StockTextNeighbors[] {
  const paymentLevels = input.payments.map((_payment, index) => {
    return [`payments.${index}.label`];
  });
  const statedColumn = [
    ["exampleLabel"],
    ["people.participant"],
    ["labels.stated"],
    ...(input.showTotals ? [["totals.stated"]] : []),
    ...paymentLevels,
    ["unitLabel"],
  ];
  const receivedColumn = [
    ["exampleLabel"],
    ["people.participant"],
    ["labels.received"],
    ...(input.showTotals ? [["totals.received"]] : []),
    ["unitLabel"],
  ];
  const correctionColumn = [
    ["exampleLabel"],
    ["people.worker"],
    ["labels.correction"],
    ...(input.showTotals ? [["totals.correction"]] : []),
    ["unitLabel"],
  ];
  const unresolvedColumn = [
    ["exampleLabel"],
    ["people.worker"],
    ["labels.unresolved"],
    ...(input.showTotals ? [["totals.unresolved"]] : []),
    ["unitLabel"],
  ];
  return [
    ..._addVerticalChain(statedColumn),
    ..._addVerticalChain(receivedColumn),
    ..._addVerticalChain(correctionColumn),
    ..._addVerticalChain(unresolvedColumn),
  ];
}

/**
 * Returns symmetric transitive horizontal and vertical clearance relations for
 * heading, participant/worker, legend, totals, payment labels, and footer.
 */
export function getBenefitClearanceRelations(
  input: Readonly<Input>,
): StockTextNeighbors[] {
  const labelIds = QUANTITIES.map((quantity) => {
    return `labels.${quantity}`;
  });
  const totalIds = QUANTITIES.map((quantity) => {
    return `totals.${quantity}`;
  });
  return _mergeRelations([
    ..._addRow(["people.participant", "people.worker"]),
    ..._addRow(labelIds),
    ...(input.showTotals ? _addRow(totalIds) : []),
    ..._getColumnChains(input),
  ]);
}
