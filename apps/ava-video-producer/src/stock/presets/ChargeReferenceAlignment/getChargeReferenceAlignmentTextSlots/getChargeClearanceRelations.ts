import { CONTEXT_FIELDS } from "../CONTEXT_FIELDS.constants";
import { getComparisonFromInput } from "../getComparisonFromInput";
import type { StockTextNeighbors } from "../../../primitives/stockTextSlots";
import type { Input } from "../ChargeReferenceAlignment.schema";

type DirectionalEdge = readonly [
  first: string,
  second: string,
  kind: "left-of" | "above",
];

type MutableNeighbors = {
  above: string[];
  below: string[];
  left: string[];
  right: string[];
};

function _addEdge(
  buckets: Map<string, MutableNeighbors>,
  slotId: string,
  direction: keyof MutableNeighbors,
  peerId: string,
): void {
  const entry = buckets.get(slotId) ?? {
    above: [],
    below: [],
    left: [],
    right: [],
  };
  if (!entry[direction].includes(peerId)) {
    entry[direction].push(peerId);
  }
  buckets.set(slotId, entry);
}

function _buildNeighborsFromEdges(
  edges: readonly DirectionalEdge[],
): StockTextNeighbors[] {
  const buckets = new Map<string, MutableNeighbors>();
  edges.forEach(([first, second, kind]) => {
    if (kind === "left-of") {
      _addEdge(buckets, first, "right", second);
      _addEdge(buckets, second, "left", first);
      return;
    }
    _addEdge(buckets, first, "below", second);
    _addEdge(buckets, second, "above", first);
  });
  return Array.from(buckets.entries()).map(([slotId, entry]) => {
    return {
      slotId,
      ...(entry.above.length > 0 ? { above: entry.above } : {}),
      ...(entry.below.length > 0 ? { below: entry.below } : {}),
      ...(entry.left.length > 0 ? { left: entry.left } : {}),
      ...(entry.right.length > 0 ? { right: entry.right } : {}),
    };
  });
}

function _chainVertical(slotIds: readonly string[]): DirectionalEdge[] {
  return slotIds.flatMap((slotId, index) => {
    return slotIds.slice(index + 1).map((belowSlotId): DirectionalEdge => {
      return [slotId, belowSlotId, "above"];
    });
  });
}

function _getHorizontalEdges(
  statusSlotId: string,
  isMatched: boolean,
  hasDifference: boolean,
): DirectionalEdge[] {
  return [
    ["copy.invoice", "copy.reference", "left-of"],
    [statusSlotId, "reference.sourceLabel", "left-of"],
    ["money.currencyLabel", "reference.sourceLabel", "left-of"],
    ...(!isMatched
      ? [["rulers.0.amount", "rulers.1.amount", "left-of"] as const]
      : []),
    ...(hasDifference
      ? [["copy.difference", "comparison.difference", "left-of"] as const]
      : []),
  ];
}

/**
 * Declares symmetric transitive text-to-text clearance neighbors for
 * `charge-reference-alignment`, grouped per slot for clearance checks.
 */
export function getChargeClearanceRelations(
  input: Readonly<Input>,
): StockTextNeighbors[] {
  const { isMatched } = getComparisonFromInput(input);
  const statusSlotId = isMatched ? "copy.matched" : "copy.unmatched";
  const hasDifference = isMatched && input.showDifference;
  const copySlots = CONTEXT_FIELDS.map(([_field, copyKey]) => {
    return `copy.${copyKey}`;
  });
  const leftChain = [
    "copy.invoice",
    ...copySlots,
    statusSlotId,
    "money.currencyLabel",
    "rulers.0.amount",
    ...(isMatched ? ["rulers.1.amount"] : []),
    ...(hasDifference ? ["copy.difference"] : []),
    "copy.review",
    "copy.example",
  ];
  const rightChain = [
    "copy.reference",
    "reference.sourceLabel",
    ...(!isMatched ? ["rulers.1.amount"] : []),
    ...(hasDifference ? ["comparison.difference"] : []),
    "copy.review",
    "copy.example",
  ];
  return _buildNeighborsFromEdges([
    ..._chainVertical(leftChain),
    ..._chainVertical(rightChain),
    ..._getHorizontalEdges(statusSlotId, isMatched, hasDifference),
  ]);
}
