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

function _getHeaderAndContextEdges(statusSlotId: string): DirectionalEdge[] {
  const copySlots = CONTEXT_FIELDS.map(([_field, copyKey]) => {
    return `copy.${copyKey}`;
  });
  return [
    ["copy.invoice", "copy.reference", "left-of"],
    ["copy.invoice", copySlots[0], "above"],
    ["copy.reference", "reference.sourceLabel", "above"],
    ..._chainVertical([...copySlots, statusSlotId, "money.currencyLabel"]),
    [statusSlotId, "reference.sourceLabel", "left-of"],
    ["money.currencyLabel", "reference.sourceLabel", "left-of"],
  ];
}

function _getRulerAndFooterEdges(
  isMatched: boolean,
  hasDifference: boolean,
): DirectionalEdge[] {
  const rulerEdges: DirectionalEdge[] = isMatched
    ? _chainVertical([
        "money.currencyLabel",
        "rulers.0.amount",
        "rulers.1.amount",
      ])
    : [
        ["money.currencyLabel", "rulers.0.amount", "above"],
        ["reference.sourceLabel", "rulers.1.amount", "above"],
        ["rulers.0.amount", "rulers.1.amount", "left-of"],
      ];
  if (!hasDifference) {
    return [
      ...rulerEdges,
      ["rulers.0.amount", "copy.review", "above"],
      ["rulers.1.amount", "copy.review", "above"],
      ["copy.review", "copy.example", "above"],
    ];
  }
  return [
    ...rulerEdges,
    ["rulers.1.amount", "copy.difference", "above"],
    ["reference.sourceLabel", "comparison.difference", "above"],
    ["copy.difference", "comparison.difference", "left-of"],
    ["copy.difference", "copy.review", "above"],
    ["comparison.difference", "copy.review", "above"],
    ["copy.review", "copy.example", "above"],
  ];
}

/**
 * Declares symmetric text-to-text clearance neighbors for
 * `charge-reference-alignment`, grouped per slot for `withStockTextClearance`.
 */
export function getChargeClearanceRelations(
  input: Readonly<Input>,
): StockTextNeighbors[] {
  const { isMatched } = getComparisonFromInput(input);
  const statusSlotId = isMatched ? "copy.matched" : "copy.unmatched";
  const hasDifference = isMatched && input.showDifference;
  return _buildNeighborsFromEdges([
    ..._getHeaderAndContextEdges(statusSlotId),
    ..._getRulerAndFooterEdges(isMatched, hasDifference),
  ]);
}
