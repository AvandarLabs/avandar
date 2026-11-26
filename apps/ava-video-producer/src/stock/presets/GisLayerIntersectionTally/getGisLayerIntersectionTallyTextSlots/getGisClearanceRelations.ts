import type { StockTextNeighbors } from "../../../primitives/stockTextSlots";
import type { Input } from "../GisLayerIntersectionTally.schema";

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

function _getHouseholdCaptionEdges(
  count: number,
  operationSlotId: string,
): DirectionalEdge[] {
  const indices = Array.from({ length: count }, (_value, index) => {
    return `households.${index}.index`;
  });
  const labels = Array.from({ length: count }, (_value, index) => {
    return `households.${index}.label`;
  });
  const rowHorizontal = indices.map((indexSlot, index): DirectionalEdge => {
    return [indexSlot, labels[index], "left-of"];
  });
  return [
    [operationSlotId, indices[0], "above"],
    [operationSlotId, labels[0], "above"],
    ..._chainVertical(indices),
    ..._chainVertical(labels),
    ...rowHorizontal,
  ];
}

/**
 * Declares symmetric text-to-text clearance neighbors for
 * `gis-layer-intersection-tally`, grouped per slot for clearance checks.
 */
export function getGisClearanceRelations(
  input: Readonly<Input>,
): StockTextNeighbors[] {
  const operationSlotId =
    input.operation === "intersection"
      ? "copy.intersection"
      : "copy.difference";
  const measureSlotId = `copy.${input.measure}`;
  return _buildNeighborsFromEdges([
    ["copy.context", operationSlotId, "above"],
    [operationSlotId, "layers.0.label", "above"],
    [operationSlotId, "layers.1.label", "above"],
    ["layers.0.label", "layers.1.label", "left-of"],
    ["layers.0.label", "copy.selected", "above"],
    ["layers.1.label", "copy.total", "above"],
    ["copy.selected", "copy.total", "left-of"],
    ["copy.selected", "tally.ratio", "above"],
    ["copy.selected", measureSlotId, "above"],
    ["copy.total", measureSlotId, "above"],
    ["tally.ratio", measureSlotId, "left-of"],
    ..._getHouseholdCaptionEdges(input.households.length, operationSlotId),
  ]);
}
