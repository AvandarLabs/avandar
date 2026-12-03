import type { StockTextNeighbors } from "../../../primitives/stockTextSlots";
import type { Input } from "../PooledDonorAllocation.schema";

type DirectionalEdge = readonly [
  first: string,
  second: string,
  kind: "left-of" | "above",
];

type NeighborBuckets = {
  above: string[];
  below: string[];
  left: string[];
  right: string[];
};

function _addEdge(
  buckets: Map<string, NeighborBuckets>,
  slotId: string,
  direction: keyof NeighborBuckets,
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
  const buckets = new Map<string, NeighborBuckets>();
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

function _chainHorizontal(slotIds: readonly string[]): DirectionalEdge[] {
  return slotIds.flatMap((slotId, index) => {
    return slotIds.slice(index + 1).map((rightSlotId): DirectionalEdge => {
      return [slotId, rightSlotId, "left-of"];
    });
  });
}

function _chainTiersVertically(
  tiers: ReadonlyArray<readonly string[]>,
): DirectionalEdge[] {
  return tiers.flatMap((upperTier, index) => {
    const lowerSlots = tiers.slice(index + 1).flat();
    return upperTier.flatMap((upperSlot) => {
      return lowerSlots.map((lowerSlot): DirectionalEdge => {
        return [upperSlot, lowerSlot, "above"];
      });
    });
  });
}

function _getEnvelopeEdges(input: Readonly<Input>): DirectionalEdge[] {
  if (!input.showAllocationTotals) {
    return [];
  }
  return input.requests.map((_request, index): DirectionalEdge => {
    return [
      `requests.${index}.ordinal`,
      `requests.${index}.allocatedCredits`,
      "left-of",
    ];
  });
}

/** Declares symmetric transitive text clearance for allocation slots. */
export function getAllocationClearanceRelations(
  input: Readonly<Input>,
): StockTextNeighbors[] {
  const donorIds = input.contributions.map((_donor, index) => {
    return `contributions.${index}.donorLabel`;
  });
  const requestIds = input.requests.map((_request, index) => {
    return `requests.${index}.label`;
  });
  const poolRow = [
    "labels.remaining",
    ...(input.showAllocationTotals ? ["pool.remaining"] : []),
  ];
  const unitRow = ["labels.unit", "labels.allocated"];
  const footerRow = [
    "labels.coordinator",
    "labels.earmarked",
    "labels.flexible",
  ];
  return _buildNeighborsFromEdges([
    ..._chainTiersVertically([
      ["scenarioCaption"],
      donorIds,
      ["labels.pool"],
      poolRow,
      requestIds,
      unitRow,
      footerRow,
    ]),
    ..._chainHorizontal(donorIds),
    ..._chainHorizontal(poolRow),
    ..._chainHorizontal(requestIds),
    ..._chainHorizontal(unitRow),
    ..._chainHorizontal(footerRow),
    ..._getEnvelopeEdges(input),
  ]);
}
