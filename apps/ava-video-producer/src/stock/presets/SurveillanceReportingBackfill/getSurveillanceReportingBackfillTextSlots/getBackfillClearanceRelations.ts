import type { StockTextNeighbors } from "../../../primitives/stockTextSlots";
import type { Input } from "../SurveillanceReportingBackfill.schema";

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

function _addBackfillHeaderAndBinChains(
  map: Map<string, NeighborSets>,
  binIds: readonly string[],
): void {
  _linkChain(
    map,
    [
      "copy.context",
      "copy.earlier",
      "snapshots.0.label",
      "totals.earlier",
      "copy.newReports",
      "copy.axis",
    ],
    "vertical",
  );
  _linkChain(
    map,
    [
      "copy.context",
      "copy.revised",
      "snapshots.1.label",
      "totals.revised",
      "copy.newReports",
      "copy.axis",
    ],
    "vertical",
  );
  _linkPairs(
    map,
    [
      "copy.context",
      "copy.earlier",
      "copy.revised",
      "snapshots.0.label",
      "snapshots.1.label",
      "totals.earlier",
      "totals.revised",
      "copy.newReports",
    ],
    binIds,
    "vertical",
  );
  _linkPairs(map, binIds, ["copy.axis"], "vertical");
}

function _addBackfillVerticalChains(
  map: Map<string, NeighborSets>,
  recordKeyIds: readonly string[],
  recordLabelIds: readonly string[],
  binIds: readonly string[],
): void {
  _addBackfillHeaderAndBinChains(map, binIds);
  _linkChain(
    map,
    [
      "copy.context",
      "copy.revised",
      "snapshots.1.label",
      ...recordKeyIds,
      "copy.axis",
    ],
    "vertical",
  );
  if (recordKeyIds.length > 0) {
    _linkPairs(map, [recordKeyIds[0]], ["copy.newReports"], "vertical");
  }
  _linkChain(
    map,
    [
      "copy.context",
      "copy.revised",
      "snapshots.1.label",
      ...recordLabelIds,
      "copy.unit",
    ],
    "vertical",
  );
}

function _addBackfillHorizontalChains(
  map: Map<string, NeighborSets>,
  recordKeyIds: readonly string[],
  recordLabelIds: readonly string[],
  binIds: readonly string[],
): void {
  _linkChain(map, ["copy.earlier", "copy.revised"], "horizontal");
  _linkChain(map, ["snapshots.0.label", "snapshots.1.label"], "horizontal");
  _linkChain(
    map,
    [
      "totals.earlier",
      "totals.revised",
      ...(recordKeyIds.length > 0 ? [recordKeyIds[0], recordLabelIds[0]] : []),
    ],
    "horizontal",
  );
  recordKeyIds.forEach((keyId, index) => {
    _linkChain(map, [keyId, recordLabelIds[index]], "horizontal");
  });
  _linkPairs(
    map,
    ["copy.newReports"],
    [...recordKeyIds.slice(1), ...recordLabelIds.slice(1)],
    "horizontal",
  );
  _linkChain(map, binIds, "horizontal");
  const bottomRightIds = [
    ...recordKeyIds.slice(10),
    ...recordLabelIds.slice(10),
    "copy.unit",
  ];
  _linkPairs(map, binIds, bottomRightIds, "horizontal");
  _linkChain(map, ["copy.axis", "copy.unit"], "horizontal");
}

/**
 * Returns symmetric, transitively closed text-to-text clearance relations for
 * all static `surveillance-reporting-backfill` labels.
 */
export function getBackfillClearanceRelations(
  input: Readonly<Input>,
): StockTextNeighbors[] {
  const map = new Map<string, NeighborSets>();
  const recordKeyIds = input.records.map((_record, index) => {
    return `records.${index}.key`;
  });
  const recordLabelIds = input.records.map((_record, index) => {
    return `records.${index}.label`;
  });
  const binIds = input.eventBins.map((_bin, index) => {
    return `eventBins.${index}.label`;
  });
  _addBackfillVerticalChains(map, recordKeyIds, recordLabelIds, binIds);
  _addBackfillHorizontalChains(map, recordKeyIds, recordLabelIds, binIds);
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
