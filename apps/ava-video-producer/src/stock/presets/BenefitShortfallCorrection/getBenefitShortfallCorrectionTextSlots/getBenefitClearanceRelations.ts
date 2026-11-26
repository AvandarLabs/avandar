import type { StockTextNeighbors } from "../../../primitives/stockTextSlots";
import type { Input } from "../BenefitShortfallCorrection.schema";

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

function _addVertical(
  upper: string,
  lower: string,
): readonly StockTextNeighbors[] {
  return [
    { slotId: upper, below: [lower] },
    { slotId: lower, above: [upper] },
  ];
}

function _mergeRelations(
  entries: readonly StockTextNeighbors[],
): StockTextNeighbors[] {
  const buckets = new Map<
    string,
    {
      above: Set<string>;
      below: Set<string>;
      left: Set<string>;
      right: Set<string>;
    }
  >();
  entries.forEach((entry) => {
    const bucket = buckets.get(entry.slotId) ?? {
      above: new Set<string>(),
      below: new Set<string>(),
      left: new Set<string>(),
      right: new Set<string>(),
    };
    buckets.set(entry.slotId, bucket);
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

function _getLegendAndPaymentVerticals(
  input: Readonly<Input>,
): StockTextNeighbors[] {
  const labelIds = QUANTITIES.map((quantity) => {
    return `labels.${quantity}`;
  });
  const totalIds = QUANTITIES.map((quantity) => {
    return `totals.${quantity}`;
  });
  const paymentIds = input.payments.map((_payment, index) => {
    return `payments.${index}.label`;
  });
  const totalsRelations = input.showTotals
    ? [
        ..._addRow(totalIds),
        ...QUANTITIES.flatMap((quantity) => {
          return _addVertical(`labels.${quantity}`, `totals.${quantity}`);
        }),
        ..._addVertical("totals.stated", paymentIds[0]),
      ]
    : [..._addVertical("labels.stated", paymentIds[0])];
  const paymentChain = paymentIds.flatMap((slotId, index) => {
    return index + 1 < paymentIds.length
      ? _addVertical(slotId, paymentIds[index + 1])
      : _addVertical(slotId, "unitLabel");
  });
  return [..._addRow(labelIds), ...totalsRelations, ...paymentChain];
}

/**
 * Returns symmetric transitive horizontal and vertical clearance relations for
 * heading, participant/worker, legend, totals, payment labels, and footer.
 */
export function getBenefitClearanceRelations(
  input: Readonly<Input>,
): StockTextNeighbors[] {
  return _mergeRelations([
    ..._addRow(["people.participant", "people.worker"]),
    ..._addVertical("exampleLabel", "people.participant"),
    ..._addVertical("exampleLabel", "people.worker"),
    ..._addVertical("people.participant", "labels.stated"),
    ..._addVertical("people.participant", "labels.received"),
    ..._addVertical("people.worker", "labels.correction"),
    ..._addVertical("people.worker", "labels.unresolved"),
    ..._getLegendAndPaymentVerticals(input),
  ]);
}
